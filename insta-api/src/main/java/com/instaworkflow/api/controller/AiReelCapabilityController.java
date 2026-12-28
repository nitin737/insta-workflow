package com.instaworkflow.api.controller;

import com.instaworkflow.api.service.AiReelCapabilityCatalog;
import com.instaworkflow.api.service.AiReelFixtureService;
import com.instaworkflow.api.service.AiReelMediaAdapterService;
import com.instaworkflow.api.service.UnsupportedAiReelCapabilityException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/ai-reels")
public class AiReelCapabilityController {
    private final AiReelCapabilityCatalog catalog;
    private final AiReelFixtureService fixtures;
    private final AiReelMediaAdapterService mediaAdapters;

    public AiReelCapabilityController(AiReelCapabilityCatalog catalog, AiReelFixtureService fixtures,
                                       AiReelMediaAdapterService mediaAdapters) {
        this.catalog = catalog;
        this.fixtures = fixtures;
        this.mediaAdapters = mediaAdapters;
    }

    @GetMapping("/capabilities")
    public Map<String, Object> capabilities() {
        return catalog.catalog();
    }

    @PostMapping("/fixtures/resolve")
    public ResponseEntity<?> resolveFixture(@RequestBody(required = false) Map<String, Object> request) {
        if (request == null) {
            return error("INVALID_REQUEST", "Request body is required.");
        }
        try {
            Object configurationValue = request.containsKey("configuration")
                    ? request.get("configuration")
                    : request;
            if (!(configurationValue instanceof Map<?, ?> rawConfiguration)) {
                return error("INVALID_REQUEST", "configuration must be an object.");
            }
            Map<String, Object> configuration = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : rawConfiguration.entrySet()) {
                if (!(entry.getKey() instanceof String key)) {
                    return error("INVALID_REQUEST", "configuration keys must be strings.");
                }
                configuration.put(key, entry.getValue());
            }
            catalog.validate(configuration);
            String creationMode = String.valueOf(configuration.get("creationMode"));
            String fixtureId = String.valueOf(configuration.getOrDefault("fixtureId",
                    "TOPIC_TO_REEL".equalsIgnoreCase(creationMode)
                            ? "topic.educational.v1"
                            : "script.educational.v1"));
            Map<String, Object> storyboard = fixtures.resolve(creationMode, fixtureId);
            Map<String, Object> response = new LinkedHashMap<>();
            response.put("catalogVersion", AiReelCapabilityCatalog.CATALOG_VERSION);
            response.put("storyboard", storyboard);
            return ResponseEntity.ok(response);
        } catch (UnsupportedAiReelCapabilityException ex) {
            return error(ex.getCode(), ex.getMessage());
        }
    }

    @GetMapping("/assets/resolve")
    public ResponseEntity<?> resolveAsset(@RequestParam(defaultValue = "missing") String assetId) {
        try {
            Map<String, Object> response = new LinkedHashMap<>();
            response.put("catalogVersion", AiReelCapabilityCatalog.CATALOG_VERSION);
            response.put("asset", fixtures.resolveAsset(assetId));
            return ResponseEntity.ok(response);
        } catch (UnsupportedAiReelCapabilityException ex) {
            return error(ex.getCode(), ex.getMessage());
        }
    }

    @GetMapping("/media/narration")
    public ResponseEntity<?> resolveNarration(
            @RequestParam(defaultValue = "silent") String mode,
            @RequestParam(required = false) String trackId) {
        try {
            return mediaResponse(Map.of("narration", mediaAdapters.narration(mode, trackId)));
        } catch (UnsupportedAiReelCapabilityException ex) {
            return error(ex.getCode(), ex.getMessage());
        }
    }

    @GetMapping("/media/subtitles")
    public ResponseEntity<?> resolveSubtitle(@RequestParam(required = false) String presetId) {
        try {
            return mediaResponse(Map.of("subtitle", mediaAdapters.subtitle(presetId)));
        } catch (UnsupportedAiReelCapabilityException ex) {
            return error(ex.getCode(), ex.getMessage());
        }
    }

    @GetMapping("/media/music")
    public ResponseEntity<?> resolveMusic(@RequestParam(defaultValue = "none") String trackId) {
        try {
            return mediaResponse(Map.of("music", mediaAdapters.music(trackId)));
        } catch (UnsupportedAiReelCapabilityException ex) {
            return error(ex.getCode(), ex.getMessage());
        }
    }

    private ResponseEntity<?> mediaResponse(Map<String, Object> media) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("catalogVersion", AiReelCapabilityCatalog.CATALOG_VERSION);
        response.putAll(media);
        return ResponseEntity.ok(response);
    }

    private ResponseEntity<?> error(String code, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", code);
        body.put("message", message);
        body.put("catalogVersion", AiReelCapabilityCatalog.CATALOG_VERSION);
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(body);
    }
}
