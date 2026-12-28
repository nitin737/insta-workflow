package com.instaworkflow.api.service;

import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
public class AiReelFixtureService {
    private static final String FIXTURE_VERSION = "1";

    public Map<String, Object> resolve(String creationMode, String fixtureId) {
        String normalizedMode = creationMode == null ? "" : creationMode.toUpperCase(Locale.ROOT);
        if (!List.of("TOPIC_TO_REEL", "SCRIPT_TO_REEL").contains(normalizedMode)) {
            throw new UnsupportedAiReelCapabilityException(
                    "FIXTURE_NOT_FOUND", "No fixture exists for creation mode '" + creationMode + "'.");
        }
        String normalizedFixtureId = fixtureId == null ? "" : fixtureId;
        if (!("TOPIC_TO_REEL".equals(normalizedMode) && "topic.educational.v1".equals(normalizedFixtureId))
                && !("SCRIPT_TO_REEL".equals(normalizedMode) && "script.educational.v1".equals(normalizedFixtureId))) {
            throw new UnsupportedAiReelCapabilityException(
                    "FIXTURE_NOT_FOUND",
                    "Fixture '" + fixtureId + "' was not found for catalog fixture version " + FIXTURE_VERSION + ".");
        }

        Map<String, Object> storyboard = new LinkedHashMap<>();
        storyboard.put("fixtureId", normalizedFixtureId);
        storyboard.put("fixtureVersion", FIXTURE_VERSION);
        storyboard.put("creationMode", normalizedMode);
        storyboard.put("variant", "EDUCATIONAL");
        storyboard.put("hook", "Learn this in three clear steps");
        storyboard.put("estimatedDurationSeconds", 15);
        storyboard.put("scriptSummary", "Introduce the idea, explain the key detail, and close with a concise takeaway.");
        storyboard.put("scenes", List.of(
                Map.of("id", "scene-1", "narration", "Introduce the idea.", "visualPrompt", "A clean educational title card", "durationSeconds", 5),
                Map.of("id", "scene-2", "narration", "Show the key detail.", "visualPrompt", "A deterministic local diagram", "durationSeconds", 5),
                Map.of("id", "scene-3", "narration", "Close with the takeaway.", "visualPrompt", "A concise summary card", "durationSeconds", 5)));
        return storyboard;
    }

    public Map<String, Object> resolveAsset(String requestedAssetId) {
        if ("exhausted".equalsIgnoreCase(requestedAssetId) || "no-valid-source".equalsIgnoreCase(requestedAssetId)) {
            throw new UnsupportedAiReelCapabilityException(
                    "ASSET_STAGE_FAILED",
                    "No supported asset source is available after bundled image, deterministic background, and HTML scene fallbacks.");
        }
        if (requestedAssetId == null || "missing-bundled-image".equals(requestedAssetId)
                || "missing".equalsIgnoreCase(requestedAssetId)) {
            return Map.of("source", "deterministic_background", "assetId", "local-background-1",
                    "fallbackReason", "Bundled image fixture unavailable.");
        }
        if ("bundled-image".equals(requestedAssetId)) {
            return Map.of("source", "bundled_image", "assetId", "local-image-1");
        }
        return Map.of("source", "html_scene", "assetId", "local-html-1",
                "fallbackReason", "Bundled image and deterministic background unavailable.");
    }
}
