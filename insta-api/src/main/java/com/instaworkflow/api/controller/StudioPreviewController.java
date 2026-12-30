package com.instaworkflow.api.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.BrandThemePayload;
import com.instaworkflow.api.service.RendererUnavailableException;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.SecretRedactor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Sandboxed SSR HTML preview proxy (INV-5, REQ-09, REQ-10).
 * Never acquires RenderingService.browserLock or launches Playwright.
 */
@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1")
public class StudioPreviewController {

    private static final long DEFAULT_TENANT_ID = 1L;
    private static final int MAX_TOPIC_LENGTH = 200;
    private static final int MAX_BRAND_KIT_ID_LENGTH = 128;
    private static final int MIN_SLIDES = 1;
    private static final int MAX_SLIDES = 10;
    private static final Set<String> VALID_PREVIEW_FORMATS = Set.of("carousel", "single", "story");
    private static final Set<String> VALID_SINGLE_RATIOS = Set.of("1:1", "4:5");
    private static final List<String> LEGACY_SLIDE_KEYS = List.of("slide1", "slide2", "slide3", "slide4", "slide5");

    private final RenderingService renderingService;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public StudioPreviewController(RenderingService renderingService) {
        this.renderingService = renderingService;
    }

    @PostMapping("/carousels/ssr-previews")
    public ResponseEntity<?> createSsrPreview(@RequestBody(required = false) String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            return badRequest("Request body is required.");
        }

        final JsonNode root;
        try {
            root = objectMapper.readTree(rawBody);
        } catch (Exception ex) {
            return badRequest("Invalid JSON request body.");
        }
        if (root == null || !root.isObject()) {
            return badRequest("Request body must be a JSON object.");
        }

        try {
            Map<String, Object> rendererPayload = buildRendererPayload(root);
            JsonNode responseNode = renderingService.proxySsrPreview(rendererPayload);
            return ResponseEntity.ok(objectMapper.convertValue(responseNode, Map.class));
        } catch (IllegalArgumentException ex) {
            return badRequest(ex.getMessage());
        } catch (RendererUnavailableException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    private Map<String, Object> buildRendererPayload(JsonNode root) {
        String topic = readOptionalString(root, "topic", MAX_TOPIC_LENGTH);
        String pillar = readOptionalString(root, "pillar", 200);
        String tone = readOptionalString(root, "tone", 200);
        String templateName = readOptionalString(root, "templateName", 64);

        String rawFormat = readOptionalString(root, "format", 32);
        String format = (rawFormat == null || rawFormat.isBlank())
                ? "carousel"
                : rawFormat.trim().toLowerCase(Locale.ROOT);
        if (!VALID_PREVIEW_FORMATS.contains(format)) {
            throw new IllegalArgumentException(
                    "Invalid 'format' value '" + format + "'. Supported preview formats: carousel, single, story.");
        }

        String rawAspectRatio = readOptionalString(root, "aspectRatio", 16);
        String aspectRatio = validateAspectRatio(format, rawAspectRatio);

        Integer slideIndex = null;
        if (root.has("slideIndex") && !root.get("slideIndex").isNull()) {
            JsonNode indexNode = root.get("slideIndex");
            if (!indexNode.isIntegralNumber() || !indexNode.canConvertToInt()) {
                throw new IllegalArgumentException("'slideIndex' must be an integer between 0 and 9.");
            }
            int parsed = indexNode.asInt();
            if (parsed < 0 || parsed > 9) {
                throw new IllegalArgumentException("'slideIndex' must be between 0 and 9.");
            }
            slideIndex = parsed;
        }

        boolean isSingleFrame = "single".equals(format) || "story".equals(format);
        Map<String, Object> payload = new LinkedHashMap<>();
        if (topic != null) payload.put("topic", topic);
        if (pillar != null) payload.put("pillar", pillar);
        if (tone != null) payload.put("tone", tone);
        if (templateName != null) payload.put("templateName", templateName);
        payload.put("format", format);
        if (aspectRatio != null) {
            payload.put("aspectRatio", aspectRatio);
        }

        boolean hasSlidesArray = root.has("slides") && !root.get("slides").isNull();
        if (hasSlidesArray) {
            JsonNode slidesNode = root.get("slides");
            if (!slidesNode.isArray()) {
                throw new IllegalArgumentException("'slides' must be a JSON array.");
            }
            if (slidesNode.size() < MIN_SLIDES || slidesNode.size() > MAX_SLIDES) {
                throw new IllegalArgumentException(
                        "'slides' must contain between " + MIN_SLIDES + " and " + MAX_SLIDES + " items.");
            }
            List<Object> slides = new ArrayList<>();
            if (isSingleFrame && slideIndex != null) {
                if (slideIndex >= slidesNode.size()) {
                    throw new IllegalArgumentException(
                            "'slideIndex' (" + slideIndex + ") is out of range for " + slidesNode.size() + " slides.");
                }
                JsonNode selected = slidesNode.get(slideIndex);
                if (selected == null || !selected.isObject()) {
                    throw new IllegalArgumentException("Each item in 'slides' must be a JSON object.");
                }
                slides.add(objectMapper.convertValue(selected, Map.class));
            } else {
                for (JsonNode slide : slidesNode) {
                    if (slide == null || !slide.isObject()) {
                        throw new IllegalArgumentException("Each item in 'slides' must be a JSON object.");
                    }
                    slides.add(objectMapper.convertValue(slide, Map.class));
                }
            }
            payload.put("slides", slides);
        } else {
            List<Map.Entry<String, JsonNode>> presentLegacy = new ArrayList<>();
            for (String key : LEGACY_SLIDE_KEYS) {
                if (root.has(key) && !root.get(key).isNull()) {
                    JsonNode slideNode = root.get(key);
                    if (!slideNode.isObject()) {
                        throw new IllegalArgumentException("'" + key + "' must be a JSON object.");
                    }
                    presentLegacy.add(Map.entry(key, slideNode));
                }
            }
            if (presentLegacy.isEmpty()) {
                throw new IllegalArgumentException("Provide non-empty 'slides' (1-10 items) or legacy 'slide1..slide5'.");
            }
            if (isSingleFrame && slideIndex != null) {
                if (slideIndex >= presentLegacy.size()) {
                    throw new IllegalArgumentException(
                            "'slideIndex' (" + slideIndex + ") is out of range for " + presentLegacy.size() + " slides.");
                }
                Map.Entry<String, JsonNode> selected = presentLegacy.get(slideIndex);
                payload.put(selected.getKey(), objectMapper.convertValue(selected.getValue(), Map.class));
            } else {
                for (Map.Entry<String, JsonNode> entry : presentLegacy) {
                    payload.put(entry.getKey(), objectMapper.convertValue(entry.getValue(), Map.class));
                }
            }
        }

        // brandTokens takes precedence over brandKitId when both are supplied
        String brandKitId = readOptionalString(root, "brandKitId", MAX_BRAND_KIT_ID_LENGTH);
        BrandThemePayload.ThemeAndBrand resolvedBrand = null;
        if (root.has("brandTokens") && !root.get("brandTokens").isNull()) {
            BrandThemePayload parsedTokens = BrandThemePayload.parseAndValidate(root.get("brandTokens"));
            resolvedBrand = parsedTokens.toThemeAndBrand();
        } else if (brandKitId != null && !brandKitId.isBlank()) {
            resolvedBrand = renderingService.resolveBrandRenderData(brandKitId.trim(), DEFAULT_TENANT_ID);
        }

        if (resolvedBrand != null) {
            if (!resolvedBrand.theme().isEmpty()) {
                payload.put("theme", resolvedBrand.theme());
            }
            if (!resolvedBrand.brand().isEmpty()) {
                payload.put("brand", resolvedBrand.brand());
            }
        }

        return payload;
    }

    private static String validateAspectRatio(String format, String rawAspectRatio) {
        String trimmed = rawAspectRatio == null ? "" : rawAspectRatio.trim();
        if ("carousel".equals(format)) {
            if (!trimmed.isEmpty()) {
                throw new IllegalArgumentException(
                        "Invalid 'aspectRatio' value '" + trimmed + "' for format 'carousel'. Aspect ratio applies only to 'single' and 'story'.");
            }
            return null;
        }
        if ("story".equals(format)) {
            String resolved = trimmed.isEmpty() ? "9:16" : trimmed;
            if (!"9:16".equals(resolved)) {
                throw new IllegalArgumentException(
                        "Invalid 'aspectRatio' value '" + resolved + "' for format 'story'. Supported value: 9:16.");
            }
            return resolved;
        }
        String resolved = trimmed.isEmpty() ? "4:5" : trimmed;
        if (!VALID_SINGLE_RATIOS.contains(resolved)) {
            throw new IllegalArgumentException(
                    "Invalid 'aspectRatio' value '" + resolved + "' for format 'single'. Supported values: 1:1, 4:5.");
        }
        return resolved;
    }

    private static String readOptionalString(JsonNode root, String field, int maxLength) {
        if (!root.has(field) || root.get(field).isNull()) {
            return null;
        }
        JsonNode node = root.get(field);
        if (!node.isTextual()) {
            throw new IllegalArgumentException("'" + field + "' must be a string or null.");
        }
        String value = node.asText();
        if (value.length() > maxLength) {
            throw new IllegalArgumentException(
                    "'" + field + "' must be at most " + maxLength + " characters.");
        }
        return value;
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadableBody() {
        return badRequest("Invalid JSON request body.");
    }

    private static ResponseEntity<Map<String, String>> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(message)));
    }
}
