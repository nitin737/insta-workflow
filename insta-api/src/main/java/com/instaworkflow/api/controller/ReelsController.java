package com.instaworkflow.api.controller;

import com.instaworkflow.api.dto.AudioTrack;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.VideoRendererClient;
import com.instaworkflow.api.service.VideoRendererUnavailableException;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/reels")
public class ReelsController {
    private static final long DEFAULT_TENANT_ID = 1L;

    private final VideoRendererClient videoRendererClient;
    private final JobRepository jobRepository;

    public ReelsController(VideoRendererClient videoRendererClient, JobRepository jobRepository) {
        this.videoRendererClient = videoRendererClient;
        this.jobRepository = jobRepository;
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

    @GetMapping("/{jobId}/video")
    public ResponseEntity<?> getVideo(@PathVariable UUID jobId) throws IOException {
        Job job = jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID).orElse(null);
        if (job == null || job.getVideoUrl() == null || job.getVideoUrl().isBlank()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Reel video was not found."));
        }
        String videoUrl = job.getVideoUrl().trim();
        if (videoUrl.startsWith("http://") || videoUrl.startsWith("https://")) {
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(URI.create(videoUrl))
                    .build();
        }
        Path videoPath = Path.of(videoUrl);
        if (!Files.isRegularFile(videoPath)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Reel video was not found."));
        }
        Resource resource = new FileSystemResource(videoPath);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType("video/mp4"));
        headers.setContentDispositionFormData("inline", videoPath.getFileName().toString());
        headers.setContentLength(resource.contentLength());
        return new ResponseEntity<>(resource, headers, HttpStatus.OK);
    }
}
