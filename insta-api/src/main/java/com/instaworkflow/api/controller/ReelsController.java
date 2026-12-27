package com.instaworkflow.api.controller;

import com.instaworkflow.api.dto.AudioTrack;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.VideoRendererClient;
import com.instaworkflow.api.service.VideoRendererUnavailableException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/reels")
public class ReelsController {

    private final VideoRendererClient videoRendererClient;

    public ReelsController(VideoRendererClient videoRendererClient) {
        this.videoRendererClient = videoRendererClient;
    }

    @GetMapping("/audio-tracks")
    public ResponseEntity<?> listAudioTracks() {
        try {
            List<AudioTrack> tracks = videoRendererClient.listAudioTracks();
            return ResponseEntity.ok(tracks);
        } catch (VideoRendererUnavailableException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }
}
