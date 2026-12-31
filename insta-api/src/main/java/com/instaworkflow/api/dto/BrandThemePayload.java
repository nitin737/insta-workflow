package com.instaworkflow.api.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.instaworkflow.api.entity.BrandKitEntity;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Shared Brand Kit theme-token validation and renderer payload mapping
 * (matches contract.yaml BrandThemePayload and INV-2).
 */
public record BrandThemePayload(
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
        Boolean isCustom) {

    public static final int MAX_LOGO_BYTES = 512 * 1024;
    public static final int MAX_NAME_LENGTH = 255;
    public static final int MAX_HANDLE_LENGTH = 128;
    public static final int MAX_INITIALS_LENGTH = 4;
    public static final int MAX_CTA_FOOTER_LENGTH = 80;

    public static final Pattern HEX_COLOR_PATTERN = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    public static final Pattern SAFE_LOGO_DATA_URL_PATTERN = Pattern.compile(
            "^data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$",
            Pattern.CASE_INSENSITIVE);
    public static final Set<String> VALID_BG_STYLES = Set.of("solid", "grid", "radial");
    public static final Set<String> VALID_FONT_PAIRS = Set.of("space-jetbrains", "system-mono", "editorial-mono");
    public static final Set<String> VALID_THEME_PRESETS = Set.of("obsidian-bento", "matte-dark", "editorial-paper");

    public static boolean isValidHexColor(String value) {
        return value != null && HEX_COLOR_PATTERN.matcher(value).matches();
    }

    public static boolean isValidLogoDataUrl(String value) {
        if (value == null || value.isEmpty()) {
            return false;
        }
        if (value.getBytes(StandardCharsets.UTF_8).length > MAX_LOGO_BYTES) {
            return false;
        }
        return SAFE_LOGO_DATA_URL_PATTERN.matcher(value).matches();
    }

    public static ThemeAndBrand fromEntity(BrandKitEntity entity, String defaultBrandKitId) {
        boolean isCustom = defaultBrandKitId == null || !defaultBrandKitId.equals(entity.getId());
        String bgStyle = normalizeEnum(entity.getBgStyle(), VALID_BG_STYLES, "radial");
        String fontPair = normalizeEnum(entity.getFontPair(), VALID_FONT_PAIRS, "space-jetbrains");
        String themePreset = normalizeEnum(entity.getThemePreset(), VALID_THEME_PRESETS, "obsidian-bento");

        Map<String, Object> theme = new LinkedHashMap<>();
        putIfValidHex(theme, "primary", entity.getBgHex());
        putIfValidHex(theme, "secondary", entity.getSurfaceHex());
        putIfValidHex(theme, "accent", entity.getAccent());
        putIfValidHex(theme, "neon", entity.getSecondaryAccent());
        theme.put("bgStyle", bgStyle);
        theme.put("fontPair", fontPair);
        theme.put("themePreset", themePreset);

        Map<String, Object> brand = new LinkedHashMap<>();
        if (entity.getName() != null && !entity.getName().isBlank()) {
            brand.put("name", entity.getName().trim());
        }
        if (entity.getHandle() != null && !entity.getHandle().isBlank()) {
            brand.put("handle", entity.getHandle().trim());
        }
        if (entity.getInitials() != null && !entity.getInitials().isBlank()) {
            String trimmed = entity.getInitials().trim();
            brand.put("initials", (trimmed.length() > MAX_INITIALS_LENGTH
                    ? trimmed.substring(0, MAX_INITIALS_LENGTH)
                    : trimmed).toUpperCase(Locale.ROOT));
        }
        String rawLogo = entity.getLogoDataUrl() != null ? entity.getLogoDataUrl().trim() : null;
        if (rawLogo != null && isValidLogoDataUrl(rawLogo)) {
            brand.put("logoDataUrl", rawLogo);
        }
        brand.put("bgStyle", bgStyle);
        brand.put("fontPair", fontPair);
        brand.put("themePreset", themePreset);
        brand.put("ctaFooter", entity.getCtaFooter() != null ? entity.getCtaFooter().trim() : "");
        brand.put("isCustom", isCustom);

        return new ThemeAndBrand(theme, brand);
    }

    public static BrandThemePayload parseAndValidate(JsonNode node) {
        if (node == null || !node.isObject()) {
            throw new IllegalArgumentException("'brandTokens' must be a JSON object.");
        }

        String name = readOptionalString(node, "name", MAX_NAME_LENGTH);
        String handle = readOptionalString(node, "handle", MAX_HANDLE_LENGTH);
        String rawInitials = readOptionalString(node, "initials", MAX_INITIALS_LENGTH);
        String initials = rawInitials != null && !rawInitials.isBlank()
                ? rawInitials.trim().toUpperCase(Locale.ROOT)
                : null;

        String rawLogo = readOptionalUnboundedString(node, "logoDataUrl");
        String logoDataUrl = null;
        if (rawLogo != null) {
            String trimmed = rawLogo.trim();
            if (!trimmed.isEmpty()) {
                if (!isValidLogoDataUrl(trimmed)) {
                    throw new IllegalArgumentException(
                            "Brand Kit 'logoDataUrl' must be a PNG, JPEG, or WebP base64 data URL under 512 KB.");
                }
                logoDataUrl = trimmed;
            }
        }

        String accent = readOptionalHex(node, "accent");
        String secondaryAccent = readOptionalHex(node, "secondaryAccent");
        String bgHex = readOptionalHex(node, "bgHex");
        String surfaceHex = readOptionalHex(node, "surfaceHex");

        String bgStyle = readOptionalEnum(node, "bgStyle", VALID_BG_STYLES);
        String fontPair = readOptionalEnum(node, "fontPair", VALID_FONT_PAIRS);
        String themePreset = readOptionalEnum(node, "themePreset", VALID_THEME_PRESETS);
        String ctaFooter = readOptionalString(node, "ctaFooter", MAX_CTA_FOOTER_LENGTH);

        Boolean isCustom = null;
        if (node.has("isCustom") && !node.get("isCustom").isNull()) {
            JsonNode flagNode = node.get("isCustom");
            if (!flagNode.isBoolean()) {
                throw new IllegalArgumentException("'brandTokens.isCustom' must be a boolean.");
            }
            isCustom = flagNode.asBoolean();
        }

        return new BrandThemePayload(
                name != null ? name.trim() : null,
                handle != null ? handle.trim() : null,
                initials,
                logoDataUrl,
                accent,
                secondaryAccent,
                bgHex,
                surfaceHex,
                bgStyle,
                fontPair,
                themePreset,
                ctaFooter != null ? ctaFooter.trim() : null,
                isCustom);
    }

    public ThemeAndBrand toThemeAndBrand() {
        Map<String, Object> theme = new LinkedHashMap<>();
        putIfValidHex(theme, "primary", bgHex);
        putIfValidHex(theme, "secondary", surfaceHex);
        putIfValidHex(theme, "accent", accent);
        putIfValidHex(theme, "neon", secondaryAccent);
        if (bgStyle != null) {
            theme.put("bgStyle", bgStyle);
        }
        if (fontPair != null) {
            theme.put("fontPair", fontPair);
        }
        if (themePreset != null) {
            theme.put("themePreset", themePreset);
        }

        Map<String, Object> brand = new LinkedHashMap<>();
        if (name != null && !name.isBlank()) {
            brand.put("name", name);
        }
        if (handle != null && !handle.isBlank()) {
            brand.put("handle", handle);
        }
        if (initials != null && !initials.isBlank()) {
            brand.put("initials", initials);
        }
        if (logoDataUrl != null) {
            brand.put("logoDataUrl", logoDataUrl);
        }
        if (bgStyle != null) {
            brand.put("bgStyle", bgStyle);
        }
        if (fontPair != null) {
            brand.put("fontPair", fontPair);
        }
        if (themePreset != null) {
            brand.put("themePreset", themePreset);
        }
        if (ctaFooter != null) {
            brand.put("ctaFooter", ctaFooter);
        }
        if (isCustom != null) {
            brand.put("isCustom", isCustom);
        }
        return new ThemeAndBrand(theme, brand);
    }

    private static void putIfValidHex(Map<String, Object> target, String key, String value) {
        if (value == null) {
            return;
        }
        String trimmed = value.trim();
        if (isValidHexColor(trimmed)) {
            target.put(key, trimmed.toUpperCase(Locale.ROOT));
        }
    }

    private static String normalizeEnum(String value, Set<String> allowed, String fallback) {
        if (value == null) {
            return fallback;
        }
        String trimmed = value.trim();
        return allowed.contains(trimmed) ? trimmed : fallback;
    }

    private static String readOptionalUnboundedString(JsonNode node, String field) {
        if (!node.has(field) || node.get(field).isNull()) {
            return null;
        }
        JsonNode child = node.get(field);
        if (!child.isTextual()) {
            throw new IllegalArgumentException("'brandTokens." + field + "' must be a string or null.");
        }
        return child.asText();
    }

    private static String readOptionalString(JsonNode node, String field, int maxLength) {
        String value = readOptionalUnboundedString(node, field);
        if (value == null) {
            return null;
        }
        if (value.trim().length() > maxLength) {
            throw new IllegalArgumentException(
                    "'brandTokens." + field + "' must be at most " + maxLength + " characters.");
        }
        return value;
    }

    private static String readOptionalHex(JsonNode node, String field) {
        String value = readOptionalUnboundedString(node, field);
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (!isValidHexColor(trimmed)) {
            throw new IllegalArgumentException(
                    "'brandTokens." + field + "' must be a valid #RRGGBB hex color.");
        }
        return trimmed.toUpperCase(Locale.ROOT);
    }

    private static String readOptionalEnum(JsonNode node, String field, Set<String> allowed) {
        String value = readOptionalUnboundedString(node, field);
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (!allowed.contains(trimmed)) {
            throw new IllegalArgumentException(
                    "'brandTokens." + field + "' must be one of: " + String.join(", ", allowed) + ".");
        }
        return trimmed;
    }

    public record ThemeAndBrand(Map<String, Object> theme, Map<String, Object> brand) {
    }
}
