package com.instaworkflow.api.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Component
public class AiReelMediaAdapterService {
    public static final String LOCAL_DETERMINISTIC_TTS = "local-deterministic-v1";
    private static final Set<String> ALLOWED_LOCAL_LICENSES = Set.of(
            "CC0-1.0", "CC-BY-4.0", "MIT", "ROYALTY_FREE_LOCAL");

    private final String configuredLocalTts;

    public AiReelMediaAdapterService(
            @Value("${ai-reel.local-tts.authoritative-implementation:}") String configuredLocalTts) {
        this.configuredLocalTts = configuredLocalTts == null ? "" : configuredLocalTts.trim();
    }

    public Map<String, Object> narration(String mode, String trackId) {
        String normalizedMode = mode == null ? "silent" : mode.toLowerCase(Locale.ROOT);
        if ("silent".equals(normalizedMode)) {
            return Map.of("adapter", "local", "mode", "silent", "status", "supported");
        }
        if ("bundled".equals(normalizedMode) || "bundled_prerecorded".equals(normalizedMode)) {
            if (!"local-narration-1".equals(trackId)) {
                throw new UnsupportedAiReelCapabilityException(
                        "MEDIA_NOT_FOUND", "Bundled narration track was not found.");
            }
            return Map.of("adapter", "local", "mode", "bundled", "trackId", trackId,
                    "status", "supported");
        }
        if ("tts".equals(normalizedMode) && LOCAL_DETERMINISTIC_TTS.equals(configuredLocalTts)) {
            return Map.of("adapter", "local-deterministic-tts", "mode", "tts",
                    "implementation", LOCAL_DETERMINISTIC_TTS, "status", "supported");
        }
        throw new UnsupportedAiReelCapabilityException(
                "MEDIA_UNAVAILABLE",
                "Narration mode '" + mode + "' is unsupported or has no authoritative local implementation.");
    }

    public Map<String, Object> subtitle(String presetId) {
        if (!List.of("clean-default", "high-contrast").contains(presetId)) {
            throw new UnsupportedAiReelCapabilityException(
                    "MEDIA_NOT_FOUND", "Subtitle preset was not found.");
        }
        return Map.of("adapter", "local", "presetId", presetId, "status", "supported");
    }

    public Map<String, Object> music(String trackId) {
        if ("none".equals(trackId)) {
            return Map.of("adapter", "local", "trackId", "none", "license", "NONE", "status", "supported");
        }
        Map<String, Object> metadata = resolveMusicMetadata(trackId)
                .orElseThrow(() -> new UnsupportedAiReelCapabilityException(
                        "MEDIA_NOT_FOUND", "Music track was not found."));
        String license = stringValue(metadata.get("license"));
        String attribution = stringValue(metadata.get("attribution"));
        String licenseStatus = stringValue(metadata.get("licenseStatus")).toUpperCase(Locale.ROOT);
        if (license.isBlank() || !ALLOWED_LOCAL_LICENSES.contains(license.toUpperCase(Locale.ROOT))) {
            throw new UnsupportedAiReelCapabilityException(
                    "MUSIC_LICENSE_INVALID",
                    "Music track '" + trackId + "' is unavailable because license metadata is missing or invalid.");
        }
        if ("INCONCLUSIVE".equals(licenseStatus) || attribution.isBlank()) {
            throw new UnsupportedAiReelCapabilityException(
                    "POLICY_REVIEW_REQUIRED",
                    "Music track '" + trackId + "' requires license/provenance review before use.");
        }
        return metadata;
    }

    public Optional<Map<String, Object>> resolveMusicMetadata(String trackId) {
        if (trackId == null || trackId.isBlank() || "none".equals(trackId)) {
            return Optional.of(Map.of(
                    "adapter", "local",
                    "trackId", "none",
                    "license", "NONE",
                    "licenseStatus", "VALID",
                    "status", "supported"));
        }
        if ("local-licensed-1".equals(trackId)) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("adapter", "local");
            metadata.put("trackId", trackId);
            metadata.put("license", "CC0-1.0");
            metadata.put("attribution", "Local Reel Studio fixture");
            metadata.put("licenseStatus", "VALID");
            metadata.put("status", "supported");
            return Optional.of(metadata);
        }
        if ("local-missing-license-1".equals(trackId)) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("adapter", "local");
            metadata.put("trackId", trackId);
            metadata.put("attribution", "Unlicensed local fixture");
            metadata.put("licenseStatus", "INVALID");
            metadata.put("status", "blocked");
            return Optional.of(metadata);
        }
        if ("local-invalid-license-1".equals(trackId)) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("adapter", "local");
            metadata.put("trackId", trackId);
            metadata.put("license", "UNKNOWN-RESTRICTED");
            metadata.put("attribution", "Restricted local fixture");
            metadata.put("licenseStatus", "INVALID");
            metadata.put("status", "blocked");
            return Optional.of(metadata);
        }
        if ("local-inconclusive-license-1".equals(trackId)) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("adapter", "local");
            metadata.put("trackId", trackId);
            metadata.put("license", "CC-BY-4.0");
            metadata.put("attribution", "");
            metadata.put("licenseStatus", "INCONCLUSIVE");
            metadata.put("status", "review_required");
            return Optional.of(metadata);
        }
        return Optional.empty();
    }

    public boolean isAllowedLocalLicense(String license) {
        return license != null && ALLOWED_LOCAL_LICENSES.contains(license.trim().toUpperCase(Locale.ROOT));
    }

    private String stringValue(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }
}
