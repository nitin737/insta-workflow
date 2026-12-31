package com.instaworkflow.api.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CaptionVariantsResponse;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.dto.SlideRevisionResponse;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.SlideAiService;
import com.instaworkflow.api.service.SlideAiUpstreamException;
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
import java.util.List;
import java.util.Map;

/**
 * Synchronous per-slide AI revision and caption-variants endpoints (REQ-15..REQ-18, INV-6).
 * Deployment boundary: keep localhost/private-only until auth-service JWT resource-server wiring lands.
 */
@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1")
public class SlideAiController {

    private final SlideAiService slideAiService;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

    public SlideAiController(SlideAiService slideAiService) {
        this.slideAiService = slideAiService;
    }

    @PostMapping("/carousels/slide-revisions")
    public ResponseEntity<?> createSlideRevision(@RequestBody(required = false) String rawBody) {
        JsonNode root;
        try {
            root = parseObjectBody(rawBody);
            SlideAiService.SlideRevisionInput input = parseRevisionInput(root);
            SlideRevisionResponse response = slideAiService.reviseSlide(input);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (SlideAiUpstreamException ex) {
            return errorResponse(HttpStatus.BAD_GATEWAY, ex.getMessage());
        }
    }

    @PostMapping("/carousels/caption-variants")
    public ResponseEntity<?> createCaptionVariants(@RequestBody(required = false) String rawBody) {
        JsonNode root;
        try {
            root = parseObjectBody(rawBody);
            SlideAiService.CaptionVariantsInput input = parseCaptionInput(root);
            CaptionVariantsResponse response = slideAiService.generateCaptionVariants(input);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (SlideAiUpstreamException ex) {
            return errorResponse(HttpStatus.BAD_GATEWAY, ex.getMessage());
        }
    }

    private JsonNode parseObjectBody(String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            throw new IllegalArgumentException("Request body is required.");
        }
        final JsonNode root;
        try {
            root = objectMapper.readTree(rawBody);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Invalid JSON request body.", ex);
        }
        if (root == null || !root.isObject()) {
            throw new IllegalArgumentException("Request body must be a JSON object.");
        }
        return root;
    }

    private SlideAiService.SlideRevisionInput parseRevisionInput(JsonNode root) {
        String rawMode = readRequiredString(root, "mode", 32);
        SlideAiService.RevisionMode mode = SlideAiService.RevisionMode.parseStrict(rawMode);

        String topic = readRequiredString(root, "topic", SlideAiService.MAX_TOPIC_LENGTH);
        String pillar = readOptionalString(root, "pillar", 200);
        String tone = readOptionalString(root, "tone", 200);
        String instruction = readOptionalString(root, "instruction", SlideAiService.MAX_INSTRUCTION_LENGTH);

        if (!root.has("slide") || root.get("slide").isNull() || !root.get("slide").isObject()) {
            throw new IllegalArgumentException("'slide' is required and must be a JSON object.");
        }
        SlideBlock slide = parseSlideBlock(root.get("slide"), "slide");

        SlideAiService.NeighborContext neighborContext = null;
        if (root.has("neighborContext") && !root.get("neighborContext").isNull()) {
            JsonNode ctxNode = root.get("neighborContext");
            if (!ctxNode.isObject()) {
                throw new IllegalArgumentException("'neighborContext' must be a JSON object or null.");
            }
            String prevHeadline = readOptionalString(ctxNode, "prevHeadline", SlideAiService.MAX_NEIGHBOR_HEADLINE_LENGTH);
            String nextHeadline = readOptionalString(ctxNode, "nextHeadline", SlideAiService.MAX_NEIGHBOR_HEADLINE_LENGTH);
            neighborContext = new SlideAiService.NeighborContext(prevHeadline, nextHeadline);
        }

        return new SlideAiService.SlideRevisionInput(mode, slide, topic, pillar, tone, instruction, neighborContext);
    }

    private SlideAiService.CaptionVariantsInput parseCaptionInput(JsonNode root) {
        String topic = readRequiredString(root, "topic", SlideAiService.MAX_TOPIC_LENGTH);
        String pillar = readOptionalString(root, "pillar", 200);
        String tone = readOptionalString(root, "tone", 200);
        String currentCaption = readOptionalString(root, "currentCaption", SlideAiService.MAX_CAPTION_LENGTH);

        if (!root.has("slides") || root.get("slides").isNull() || !root.get("slides").isArray()) {
            throw new IllegalArgumentException("'slides' is required and must be a JSON array.");
        }
        JsonNode slidesNode = root.get("slides");
        if (slidesNode.size() < SlideAiService.MIN_SLIDES || slidesNode.size() > SlideAiService.MAX_SLIDES) {
            throw new IllegalArgumentException(
                    "'slides' must contain between " + SlideAiService.MIN_SLIDES
                            + " and " + SlideAiService.MAX_SLIDES + " items.");
        }
        List<SlideBlock> slides = new ArrayList<>(slidesNode.size());
        for (int i = 0; i < slidesNode.size(); i++) {
            JsonNode item = slidesNode.get(i);
            if (item == null || !item.isObject()) {
                throw new IllegalArgumentException("'slides[" + i + "]' must be a JSON object.");
            }
            slides.add(parseSlideBlock(item, "slides[" + i + "]"));
        }

        return new SlideAiService.CaptionVariantsInput(topic, pillar, tone, slides, currentCaption);
    }

    private SlideBlock parseSlideBlock(JsonNode node, String fieldName) {
        if (!node.has("type") || !node.get("type").isTextual() || node.get("type").asText().isBlank()) {
            throw new IllegalArgumentException("'" + fieldName + ".type' is required.");
        }
        try {
            return objectMapper.treeToValue(node, SlideBlock.class);
        } catch (Exception ex) {
            String rawType = node.get("type").asText();
            throw new IllegalArgumentException(
                    "Unsupported or malformed '" + fieldName + "' payload (type='" + rawType + "').", ex);
        }
    }

    private static String readRequiredString(JsonNode root, String field, int maxLength) {
        if (!root.has(field) || root.get(field).isNull()) {
            throw new IllegalArgumentException("'" + field + "' is required.");
        }
        JsonNode node = root.get(field);
        if (!node.isTextual()) {
            throw new IllegalArgumentException("'" + field + "' must be a string.");
        }
        String value = node.asText();
        if (value.isBlank()) {
            throw new IllegalArgumentException("'" + field + "' must be non-blank.");
        }
        if (value.length() > maxLength) {
            throw new IllegalArgumentException("'" + field + "' must be at most " + maxLength + " characters.");
        }
        return value;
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
            throw new IllegalArgumentException("'" + field + "' must be at most " + maxLength + " characters.");
        }
        return value;
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadableBody() {
        return errorResponse(HttpStatus.BAD_REQUEST, "Invalid JSON request body.");
    }

    private static ResponseEntity<Map<String, String>> errorResponse(HttpStatus status, String message) {
        return ResponseEntity.status(status)
                .body(Map.of("error", SecretRedactor.redact(message != null ? message : status.getReasonPhrase())));
    }
}
