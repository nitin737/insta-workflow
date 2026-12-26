package com.instaworkflow.api.controller;

import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.repository.BrandKitRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/brand-kits")
public class BrandKitController {

    public static final String DEFAULT_BRAND_KIT_ID = "builtin-go-ai-tech-neon";
    private static final long DEFAULT_TENANT_ID = 1L;
    private static final int MAX_ID_LENGTH = 128;
    private static final int MAX_LOGO_BYTES = 512 * 1024;
    private static final Pattern HEX_COLOR_PATTERN = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    private static final Set<String> VALID_BG_STYLES = Set.of("solid", "grid", "radial");
    private static final Set<String> VALID_FONT_PAIRS = Set.of("space-jetbrains", "system-mono", "editorial-mono");
    private static final List<String> ALLOWED_LOGO_PREFIXES = List.of(
            "data:image/png;base64,",
            "data:image/jpeg;base64,",
            "data:image/jpg;base64,",
            "data:image/webp;base64,");

    private final BrandKitRepository brandKitRepository;

    public BrandKitController(BrandKitRepository brandKitRepository) {
        this.brandKitRepository = brandKitRepository;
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
    public ResponseEntity<?> upsertBrandKit(@PathVariable String id, @RequestBody(required = false) BrandKitUpsertRequest request) {
        if (id == null || id.isBlank() || id.length() > MAX_ID_LENGTH) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit 'id' must be non-blank and at most 128 characters."));
        }
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Request body is required."));
        }
        if (request.name() == null || request.name().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit 'name' is required."));
        }
        if (request.handle() == null || request.handle().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit 'handle' is required."));
        }

        String accent = request.accent() == null || request.accent().isBlank() ? "#00ADD8" : request.accent().trim();
        String secondaryAccent = request.secondaryAccent() == null || request.secondaryAccent().isBlank() ? "#8B5CF6" : request.secondaryAccent().trim();
        String bgHex = request.bgHex() == null || request.bgHex().isBlank() ? "#0B0F19" : request.bgHex().trim();
        String surfaceHex = request.surfaceHex() == null || request.surfaceHex().isBlank() ? "#1E293B" : request.surfaceHex().trim();

        if (!isValidHex(accent) || !isValidHex(secondaryAccent) || !isValidHex(bgHex) || !isValidHex(surfaceHex)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit color fields must be valid #RRGGBB hex values."));
        }

        String bgStyle = request.bgStyle() == null || request.bgStyle().isBlank() ? "radial" : request.bgStyle().trim();
        if (!VALID_BG_STYLES.contains(bgStyle)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit 'bgStyle' must be one of: solid, grid, radial."));
        }
        String fontPair = request.fontPair() == null || request.fontPair().isBlank() ? "space-jetbrains" : request.fontPair().trim();
        if (!VALID_FONT_PAIRS.contains(fontPair)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit 'fontPair' must be one of: space-jetbrains, system-mono, editorial-mono."));
        }

        String logoDataUrl = normalizeOptional(request.logoDataUrl());
        if (logoDataUrl != null && !isValidLogoDataUrl(logoDataUrl)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Brand Kit 'logoDataUrl' must be a PNG, JPEG, or WebP base64 data URL under 512 KB."));
        }

        Optional<BrandKitEntity> existing = brandKitRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (existing.isEmpty() && brandKitRepository.existsById(id)) {
            return ResponseEntity.status(409).body(Map.of("error", "Brand Kit id is already in use."));
        }

        Instant now = Instant.now();
        Instant createdAt = parseInstantOrFallback(
                request.createdAt(),
                existing.map(BrandKitEntity::getCreatedAt).orElse(now));
        Instant updatedAt = parseInstantOrFallback(request.updatedAt(), now);

        String initials = normalizeOptional(request.initials());
        if (initials == null) {
            initials = deriveInitials(request.name().trim());
        } else if (initials.length() > 4) {
            initials = initials.substring(0, 4);
        }

        BrandKitEntity entity = existing.orElseGet(BrandKitEntity::new);
        entity.setId(id);
        entity.setTenantId(DEFAULT_TENANT_ID);
        entity.setVersion(request.version() != null && request.version() > 0 ? request.version() : 1);
        entity.setName(request.name().trim());
        entity.setHandle(request.handle().trim());
        entity.setInitials(initials.toUpperCase(Locale.ROOT));
        entity.setLogoDataUrl(logoDataUrl);
        entity.setAccent(accent.toUpperCase(Locale.ROOT));
        entity.setSecondaryAccent(secondaryAccent.toUpperCase(Locale.ROOT));
        entity.setBgHex(bgHex.toUpperCase(Locale.ROOT));
        entity.setSurfaceHex(surfaceHex.toUpperCase(Locale.ROOT));
        entity.setBgStyle(bgStyle);
        entity.setFontPair(fontPair);
        entity.setCtaFooter(request.ctaFooter() == null ? "" : request.ctaFooter().trim());
        entity.setDefault(Boolean.TRUE.equals(request.isDefault()));
        entity.setCreatedAt(createdAt);
        entity.setUpdatedAt(updatedAt);

        BrandKitEntity saved = brandKitRepository.save(entity);
        return ResponseEntity.ok(BrandKitResponse.from(saved));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteBrandKit(@PathVariable String id) {
        if (DEFAULT_BRAND_KIT_ID.equals(id)) {
            return ResponseEntity.badRequest().body(Map.of("error", "The built-in Brand Kit cannot be deleted."));
        }
        Optional<BrandKitEntity> existing = brandKitRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (existing.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Brand Kit '" + id + "' was not found."));
        }
        brandKitRepository.delete(existing.get());
        return ResponseEntity.noContent().build();
    }

    private static boolean isValidHex(String value) {
        return value != null && HEX_COLOR_PATTERN.matcher(value).matches();
    }

    private static boolean isValidLogoDataUrl(String value) {
        if (value.getBytes(StandardCharsets.UTF_8).length > MAX_LOGO_BYTES) {
            return false;
        }
        String lower = value.toLowerCase(Locale.ROOT);
        for (String prefix : ALLOWED_LOGO_PREFIXES) {
            if (lower.startsWith(prefix)) {
                return true;
            }
        }
        return false;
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

    private static Instant parseInstantOrFallback(String raw, Instant fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            return Instant.parse(raw.trim());
        } catch (DateTimeParseException ignored) {
            return fallback;
        }
    }

    public record BrandKitUpsertRequest(
            Integer version,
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
            String ctaFooter,
            Boolean isDefault,
            String createdAt,
            String updatedAt) {}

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
            String ctaFooter,
            boolean isDefault,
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
                    entity.getCtaFooter(),
                    entity.isDefault(),
                    entity.getCreatedAt().toString(),
                    entity.getUpdatedAt().toString());
        }
    }
}
