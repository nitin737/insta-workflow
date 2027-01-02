package com.instaworkflow.api.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.BrandThemePayload;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.service.SecretRedactor;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import com.instaworkflow.api.util.TimestampParser;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/brand-kits")
public class BrandKitController {

    public static final String DEFAULT_BRAND_KIT_ID = "builtin-go-ai-tech-neon";
    private static final long DEFAULT_TENANT_ID = 1L;
    private static final int MAX_ID_LENGTH = 128;
    private static final Set<String> VALID_BG_STYLES = BrandThemePayload.VALID_BG_STYLES;
    private static final Set<String> VALID_FONT_PAIRS = BrandThemePayload.VALID_FONT_PAIRS;
    private static final Set<String> VALID_THEME_PRESETS = BrandThemePayload.VALID_THEME_PRESETS;

    private final BrandKitRepository brandKitRepository;
    private final InstagramAccountRepository instagramAccountRepository;
    private final ThreadsAccountRepository threadsAccountRepository;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public BrandKitController(
            BrandKitRepository brandKitRepository,
            InstagramAccountRepository instagramAccountRepository,
            ThreadsAccountRepository threadsAccountRepository) {
        this.brandKitRepository = brandKitRepository;
        this.instagramAccountRepository = instagramAccountRepository;
        this.threadsAccountRepository = threadsAccountRepository;
    }

    @GetMapping
    public List<BrandKitResponse> listBrandKits() {
        return brandKitRepository.findByTenantIdOrderByIsDefaultDescUpdatedAtDesc(DEFAULT_TENANT_ID)
                .stream()
                .map(BrandKitResponse::from)
                .toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getBrandKit(@PathVariable String id) {
        Optional<BrandKitEntity> entity = brandKitRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (entity.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Brand Kit '" + id + "' was not found."));
        }
        return ResponseEntity.ok(BrandKitResponse.from(entity.get()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> upsertBrandKit(@PathVariable String id, @RequestBody(required = false) String rawBody) {
        if (id == null || id.isBlank() || id.length() > MAX_ID_LENGTH) {
            return badRequest("Brand Kit 'id' must be non-blank and at most 128 characters.");
        }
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

        final String name;
        final String handle;
        final String rawAccent;
        final String rawSecondaryAccent;
        final String rawBgHex;
        final String rawSurfaceHex;
        final String rawBgStyle;
        final String rawFontPair;
        final String rawThemePreset;
        final String rawLogoDataUrl;
        final String rawInitials;
        final String rawCtaFooter;
        final String rawCreatedAt;
        final String rawUpdatedAt;
        final Integer version;
        final Boolean isDefault;
        try {
            name = readOptionalString(root, "name");
            handle = readOptionalString(root, "handle");
            rawAccent = readOptionalString(root, "accent");
            rawSecondaryAccent = readOptionalString(root, "secondaryAccent");
            rawBgHex = readOptionalString(root, "bgHex");
            rawSurfaceHex = readOptionalString(root, "surfaceHex");
            rawBgStyle = readOptionalString(root, "bgStyle");
            rawFontPair = readOptionalString(root, "fontPair");
            rawThemePreset = readOptionalString(root, "themePreset");
            rawLogoDataUrl = readOptionalString(root, "logoDataUrl");
            rawInitials = readOptionalString(root, "initials");
            rawCtaFooter = readOptionalString(root, "ctaFooter");
            rawCreatedAt = readOptionalString(root, "createdAt");
            rawUpdatedAt = readOptionalString(root, "updatedAt");
            version = readOptionalInt(root, "version");
            isDefault = readOptionalBoolean(root, "isDefault");
        } catch (IllegalArgumentException ex) {
            return badRequest(ex.getMessage());
        }

        if (name == null || name.isBlank()) {
            return badRequest("Brand Kit 'name' is required.");
        }
        if (handle == null || handle.isBlank()) {
            return badRequest("Brand Kit 'handle' is required.");
        }

        String accent = rawAccent == null || rawAccent.isBlank() ? "#00ADD8" : rawAccent.trim();
        String secondaryAccent = rawSecondaryAccent == null || rawSecondaryAccent.isBlank() ? "#8B5CF6" : rawSecondaryAccent.trim();
        String bgHex = rawBgHex == null || rawBgHex.isBlank() ? "#0B0F19" : rawBgHex.trim();
        String surfaceHex = rawSurfaceHex == null || rawSurfaceHex.isBlank() ? "#1E293B" : rawSurfaceHex.trim();

        if (!isValidHex(accent) || !isValidHex(secondaryAccent) || !isValidHex(bgHex) || !isValidHex(surfaceHex)) {
            return badRequest("Brand Kit color fields must be valid #RRGGBB hex values.");
        }

        String bgStyle = rawBgStyle == null || rawBgStyle.isBlank() ? "radial" : rawBgStyle.trim();
        if (!VALID_BG_STYLES.contains(bgStyle)) {
            return badRequest("Brand Kit 'bgStyle' must be one of: solid, grid, radial.");
        }
        String fontPair = rawFontPair == null || rawFontPair.isBlank() ? "space-jetbrains" : rawFontPair.trim();
        if (!VALID_FONT_PAIRS.contains(fontPair)) {
            return badRequest("Brand Kit 'fontPair' must be one of: space-jetbrains, system-mono, editorial-mono.");
        }
        String themePreset = rawThemePreset == null || rawThemePreset.isBlank() ? "obsidian-bento" : rawThemePreset.trim();
        if (!VALID_THEME_PRESETS.contains(themePreset)) {
            return badRequest("Brand Kit 'themePreset' must be one of: obsidian-bento, matte-dark, editorial-paper.");
        }

        String logoDataUrl = normalizeOptional(rawLogoDataUrl);
        if (logoDataUrl != null && !isValidLogoDataUrl(logoDataUrl)) {
            return badRequest("Brand Kit 'logoDataUrl' must be a PNG, JPEG, or WebP base64 data URL under 512 KB.");
        }

        Optional<BrandKitEntity> existing = brandKitRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);

        boolean hasInstagramAccountId = root.has("instagramAccountId");
        UUID resolvedInstagramAccountId = existing.map(BrandKitEntity::getInstagramAccountId).orElse(null);
        if (hasInstagramAccountId) {
            JsonNode accountNode = root.get("instagramAccountId");
            if (accountNode.isNull()) {
                resolvedInstagramAccountId = null;
            } else if (!accountNode.isTextual() || accountNode.asText().isBlank()) {
                return badRequest("Brand Kit 'instagramAccountId' must be a valid UUID or null.");
            } else {
                final UUID parsedAccountId;
                try {
                    parsedAccountId = UUID.fromString(accountNode.asText().trim());
                } catch (IllegalArgumentException ex) {
                    return badRequest("Brand Kit 'instagramAccountId' must be a valid UUID or null.");
                }
                if (instagramAccountRepository.findByIdAndTenantId(parsedAccountId, DEFAULT_TENANT_ID).isEmpty()) {
                    return badRequest("Instagram account '" + parsedAccountId + "' was not found.");
                }
                resolvedInstagramAccountId = parsedAccountId;
            }
        }

        boolean hasThreadsAccountId = root.has("threadsAccountId");
        UUID resolvedThreadsAccountId = existing.map(BrandKitEntity::getThreadsAccountId).orElse(null);
        if (hasThreadsAccountId) {
            JsonNode threadsNode = root.get("threadsAccountId");
            if (threadsNode.isNull()) {
                resolvedThreadsAccountId = null;
            } else if (!threadsNode.isTextual() || threadsNode.asText().isBlank()) {
                return badRequest("Brand Kit 'threadsAccountId' must be a valid UUID or null.");
            } else {
                final UUID parsedThreadsId;
                try {
                    parsedThreadsId = UUID.fromString(threadsNode.asText().trim());
                } catch (IllegalArgumentException ex) {
                    return badRequest("Brand Kit 'threadsAccountId' must be a valid UUID or null.");
                }
                if (threadsAccountRepository.findByIdAndTenantId(parsedThreadsId, DEFAULT_TENANT_ID).isEmpty()) {
                    return badRequest("Threads account '" + parsedThreadsId + "' was not found.");
                }
                resolvedThreadsAccountId = parsedThreadsId;
            }
        }

        if (existing.isEmpty() && brandKitRepository.existsById(id)) {
            return ResponseEntity.status(409).body(Map.of("error", "Brand Kit id is already in use."));
        }

        Instant now = Instant.now();
        final Instant createdAt;
        final Instant updatedAt;
        try {
            Instant parsedCreatedAt = TimestampParser.parseOptionalInstant(rawCreatedAt, "createdAt");
            createdAt = parsedCreatedAt != null
                    ? parsedCreatedAt
                    : existing.map(BrandKitEntity::getCreatedAt).orElse(now);
            Instant parsedUpdatedAt = TimestampParser.parseOptionalInstant(rawUpdatedAt, "updatedAt");
            updatedAt = parsedUpdatedAt != null ? parsedUpdatedAt : now;
        } catch (IllegalArgumentException ex) {
            return badRequest(ex.getMessage());
        }

        String initials = normalizeOptional(rawInitials);
        if (initials == null) {
            initials = deriveInitials(name.trim());
        } else if (initials.length() > 4) {
            initials = initials.substring(0, 4);
        }

        String ctaFooter = rawCtaFooter == null ? "" : rawCtaFooter.trim();
        if (ctaFooter.length() > BrandThemePayload.MAX_CTA_FOOTER_LENGTH) {
            return badRequest("Brand Kit 'ctaFooter' must be at most "
                    + BrandThemePayload.MAX_CTA_FOOTER_LENGTH + " characters.");
        }

        BrandKitEntity entity = existing.orElseGet(BrandKitEntity::new);
        entity.setId(id);
        entity.setTenantId(DEFAULT_TENANT_ID);
        entity.setInstagramAccountId(resolvedInstagramAccountId);
        entity.setThreadsAccountId(resolvedThreadsAccountId);
        entity.setVersion(version != null && version > 0 ? version : 1);
        entity.setName(name.trim());
        entity.setHandle(handle.trim());
        entity.setInitials(initials.toUpperCase(Locale.ROOT));
        entity.setLogoDataUrl(logoDataUrl);
        entity.setAccent(accent.toUpperCase(Locale.ROOT));
        entity.setSecondaryAccent(secondaryAccent.toUpperCase(Locale.ROOT));
        entity.setBgHex(bgHex.toUpperCase(Locale.ROOT));
        entity.setSurfaceHex(surfaceHex.toUpperCase(Locale.ROOT));
        entity.setBgStyle(bgStyle);
        entity.setFontPair(fontPair);
        entity.setThemePreset(themePreset);
        entity.setCtaFooter(ctaFooter);
        entity.setDefault(Boolean.TRUE.equals(isDefault));
        entity.setCreatedAt(createdAt);
        entity.setUpdatedAt(updatedAt);

        BrandKitEntity saved = brandKitRepository.save(entity);
        return ResponseEntity.ok(BrandKitResponse.from(saved));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteBrandKit(@PathVariable String id) {
        if (DEFAULT_BRAND_KIT_ID.equals(id)) {
            return badRequest("The built-in Brand Kit cannot be deleted.");
        }
        Optional<BrandKitEntity> existing = brandKitRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (existing.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Brand Kit '" + id + "' was not found."));
        }
        brandKitRepository.delete(existing.get());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        String param = ex.getName() != null ? ex.getName() : "parameter";
        String value = ex.getValue() != null ? String.valueOf(ex.getValue()) : "null";
        return badRequest("Invalid '" + param + "' value '" + value + "'.");
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadableBody() {
        return badRequest("Invalid JSON request body.");
    }

    private static ResponseEntity<Map<String, String>> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(message)));
    }

    private static String readOptionalString(JsonNode root, String field) {
        if (!root.has(field) || root.get(field).isNull()) {
            return null;
        }
        JsonNode node = root.get(field);
        if (!node.isTextual()) {
            throw new IllegalArgumentException("Brand Kit '" + field + "' must be a string or null.");
        }
        return node.asText();
    }

    private static Integer readOptionalInt(JsonNode root, String field) {
        if (!root.has(field) || root.get(field).isNull()) {
            return null;
        }
        JsonNode node = root.get(field);
        if (!node.isIntegralNumber() || !node.canConvertToInt()) {
            throw new IllegalArgumentException("Brand Kit '" + field + "' must be an integer.");
        }
        return node.asInt();
    }

    private static Boolean readOptionalBoolean(JsonNode root, String field) {
        if (!root.has(field) || root.get(field).isNull()) {
            return null;
        }
        JsonNode node = root.get(field);
        if (!node.isBoolean()) {
            throw new IllegalArgumentException("Brand Kit '" + field + "' must be a boolean.");
        }
        return node.asBoolean();
    }

    private static boolean isValidHex(String value) {
        return BrandThemePayload.isValidHexColor(value);
    }

    private static boolean isValidLogoDataUrl(String value) {
        return BrandThemePayload.isValidLogoDataUrl(value);
    }

    private static String deriveInitials(String name) {
        String[] parts = name.trim().split("\\s+");
        if (parts.length >= 2 && !parts[0].isEmpty() && !parts[1].isEmpty()) {
            return ("" + parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase(Locale.ROOT);
        }
        return name.length() >= 2 ? name.substring(0, 2).toUpperCase(Locale.ROOT) : name.toUpperCase(Locale.ROOT);
    }

    private static String normalizeOptional(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public record BrandKitResponse(
            int version,
            String id,
            String name,
            String handle,
            String initials,
            String logoDataUrl,
            String accent,
            String secondaryAccent,
            String bgHex,
            String surfaceHex,
            String bgStyle,
            String fontPair,
            String themePreset,
            String ctaFooter,
            boolean isDefault,
            UUID instagramAccountId,
            UUID threadsAccountId,
            String createdAt,
            String updatedAt) {

        static BrandKitResponse from(BrandKitEntity entity) {
            return new BrandKitResponse(
                    entity.getVersion(),
                    entity.getId(),
                    entity.getName(),
                    entity.getHandle(),
                    entity.getInitials(),
                    entity.getLogoDataUrl(),
                    entity.getAccent(),
                    entity.getSecondaryAccent(),
                    entity.getBgHex(),
                    entity.getSurfaceHex(),
                    entity.getBgStyle(),
                    entity.getFontPair(),
                    entity.getThemePreset(),
                    entity.getCtaFooter(),
                    entity.isDefault(),
                    entity.getInstagramAccountId(),
                    entity.getThreadsAccountId(),
                    entity.getCreatedAt().toString(),
                    entity.getUpdatedAt().toString());
        }
    }
}
