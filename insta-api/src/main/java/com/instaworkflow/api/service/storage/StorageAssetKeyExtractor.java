package com.instaworkflow.api.service.storage;

import java.net.URI;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts Cloudinary public_id keys or local output/ filenames from persisted Job asset URLs
 * for best-effort post-commit cleanup. Returns {@link Optional#empty()} for external, unknown,
 * or unsafe paths without throwing.
 */
public final class StorageAssetKeyExtractor {

    private static final Pattern CLOUDINARY_UPLOAD_PATTERN =
            Pattern.compile("^/[^/]+/(?:image|video|raw)/upload/(?:v\\d+/)?(.+)$");

    private StorageAssetKeyExtractor() {
    }

    public static Optional<String> extractImageKey(String rawUrl) {
        return extract(rawUrl, new String[]{".png", ".jpg", ".jpeg", ".webp"});
    }

    public static Optional<String> extractPdfKey(String rawUrl) {
        return extract(rawUrl, new String[]{".pdf"});
    }

    public static Optional<String> extractVideoKey(String rawUrl) {
        return extract(rawUrl, new String[]{".mp4"});
    }

    private static Optional<String> extract(String rawUrl, String[] allowedExtensions) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return Optional.empty();
        }
        String trimmed = rawUrl.trim();
        if (trimmed.contains("..")) {
            return Optional.empty();
        }

        if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
            return extractCloudinaryKey(trimmed, allowedExtensions);
        }
        return extractLocalOutputKey(trimmed, allowedExtensions);
    }

    private static Optional<String> extractCloudinaryKey(String url, String[] allowedExtensions) {
        final URI uri;
        try {
            uri = URI.create(url);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
        String host = uri.getHost();
        if (host == null || !host.toLowerCase(Locale.ROOT).endsWith("cloudinary.com")) {
            return Optional.empty();
        }
        String path = uri.getPath();
        if (path == null || path.isBlank()) {
            return Optional.empty();
        }
        Matcher matcher = CLOUDINARY_UPLOAD_PATTERN.matcher(path);
        if (!matcher.matches()) {
            return Optional.empty();
        }
        String publicIdWithExt = matcher.group(1);
        if (publicIdWithExt == null || publicIdWithExt.isBlank() || publicIdWithExt.contains("..")) {
            return Optional.empty();
        }
        return stripMatchingExtension(publicIdWithExt, allowedExtensions, true);
    }

    private static Optional<String> extractLocalOutputKey(String rawPath, String[] allowedExtensions) {
        String normalized = rawPath.replace('\\', '/');
        int marker = normalized.lastIndexOf("/output/");
        String fileName;
        if (marker >= 0) {
            fileName = normalized.substring(marker + "/output/".length());
        } else if (normalized.startsWith("output/")) {
            fileName = normalized.substring("output/".length());
        } else {
            return Optional.empty();
        }
        if (fileName.isBlank() || fileName.contains("/") || fileName.contains("..")) {
            return Optional.empty();
        }
        return stripMatchingExtension(fileName, allowedExtensions, false);
    }

    private static Optional<String> stripMatchingExtension(
            String candidate, String[] allowedExtensions, boolean allowExtensionless) {
        String lower = candidate.toLowerCase(Locale.ROOT);
        for (String ext : allowedExtensions) {
            if (lower.endsWith(ext)) {
                String stripped = candidate.substring(0, candidate.length() - ext.length());
                return stripped.isBlank() ? Optional.empty() : Optional.of(stripped);
            }
        }
        if (allowExtensionless && !candidate.contains(".")) {
            return Optional.of(candidate);
        }
        return Optional.empty();
    }
}
