package com.instaworkflow.api.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class AiReelCapabilityCatalog {
    public static final String CATALOG_VERSION = "local-ai-reel-1";

    private final Map<String, Object> catalog = new LinkedHashMap<>();

    public AiReelCapabilityCatalog(
            @Value("${ai-reel.local-tts.authoritative-implementation:}") String configuredLocalTts) {
        catalog.put("version", CATALOG_VERSION);
        catalog.put("providerId", "local");
        catalog.put("creationModes", List.of("TOPIC_TO_REEL", "SCRIPT_TO_REEL"));
        catalog.put("generationModes", List.of("IMAGE_MOTION_MVP"));
        catalog.put("durationSeconds", List.of(15, 20, 30));
        catalog.put("aspectRatios", List.of("9:16"));
        catalog.put("resolutions", List.of("1080x1920"));
        catalog.put("fps", List.of(30));
        catalog.put("visualStyles", List.of("educational"));
        catalog.put("sceneCounts", List.of(3, 4, 5));
        catalog.put("transitions", List.of("cut", "fade"));
        catalog.put("cameraMotion", List.of("none", "subtle"));
        List<Object> narration = new java.util.ArrayList<>();
        narration.add("disabled");
        narration.add("bundled");
        if (AiReelMediaAdapterService.LOCAL_DETERMINISTIC_TTS.equals(
                configuredLocalTts == null ? "" : configuredLocalTts.trim())) {
            narration.add("tts");
        }
        catalog.put("narration", narration);
        catalog.put("subtitles", List.of("disabled", "preset"));
        catalog.put("assetFallbackPrecedence",
                List.of("bundled_image", "deterministic_background", "html_scene"));
    }

    public Map<String, Object> catalog() {
        return new LinkedHashMap<>(catalog);
    }

    public void validate(Map<String, Object> configuration) {
        requireValue("creationModes", "creationMode", configuration);
        requireValue("generationModes", "generationMode", configuration);
        requireValue("durationSeconds", "durationSeconds", configuration);
        requireValue("aspectRatios", "aspectRatio", configuration);
        requireValue("resolutions", "resolution", configuration);
        requireValue("fps", "fps", configuration);
        requireValue("visualStyles", "visualStyle", configuration);
        requireValue("sceneCounts", "sceneCount", configuration);
        requireValue("transitions", "transition", configuration);
        requireValue("cameraMotion", "cameraMotion", configuration);
        requireValue("narration", "narration", configuration);
        requireValue("subtitles", "subtitles", configuration);
    }

    @SuppressWarnings("unchecked")
    private void requireValue(String catalogKey, String configurationKey, Map<String, Object> configuration) {
        if (!configuration.containsKey(configurationKey)) {
            throw new UnsupportedAiReelCapabilityException(
                    "UNSUPPORTED_CAPABILITY", configurationKey + " is required.");
        }
        List<Object> supported = (List<Object>) catalog.get(catalogKey);
        Object selected = configuration.get(configurationKey);
        boolean matches = supported.stream().anyMatch(value -> value.toString().equalsIgnoreCase(String.valueOf(selected)));
        if (!matches) {
            throw new UnsupportedAiReelCapabilityException(
                    "UNSUPPORTED_CAPABILITY",
                    configurationKey + " '" + selected + "' is not supported by catalog " + CATALOG_VERSION + ".");
        }
    }
}
