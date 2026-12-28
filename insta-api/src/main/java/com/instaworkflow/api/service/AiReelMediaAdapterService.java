package com.instaworkflow.api.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class AiReelMediaAdapterService {
    public static final String LOCAL_DETERMINISTIC_TTS = "local-deterministic-v1";

    private final String configuredLocalTts;

    public AiReelMediaAdapterService(
            @Value("${ai-reel.local-tts.authoritative-implementation:}") String configuredLocalTts) {
        this.configuredLocalTts = configuredLocalTts == null ? "" : configuredLocalTts.trim();
    }

    public Map<String, Object> narration(String mode, String trackId) {
        String normalizedMode = mode == null ? "silent" : mode.toLowerCase();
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
            return Map.of("adapter", "local", "trackId", "none", "status", "supported");
        }
        if (!"local-licensed-1".equals(trackId)) {
            throw new UnsupportedAiReelCapabilityException(
                    "MEDIA_NOT_FOUND", "Music track was not found.");
        }
        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("adapter", "local");
        metadata.put("trackId", trackId);
        metadata.put("license", "CC0-1.0");
        metadata.put("attribution", "Local Reel Studio fixture");
        metadata.put("status", "supported");
        return metadata;
    }
}
