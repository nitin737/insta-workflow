package com.instaworkflow.api.controller;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.service.GitHubDiscoveryService;
import com.instaworkflow.api.service.GitHubMetadataService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/discovery")
public class DiscoveryController {

    private final GitHubDiscoveryService discoveryService;
    private final InstagramProperties instagramProperties;

    public DiscoveryController(
            GitHubDiscoveryService discoveryService,
            InstagramProperties instagramProperties) {
        this.discoveryService = discoveryService;
        this.instagramProperties = instagramProperties;
    }

    @GetMapping("/preview")
    public ResponseEntity<?> previewDiscovery(
            @RequestParam(defaultValue = "Go Bites") String pillar,
            @RequestParam(defaultValue = "educational") String tone,
            @RequestParam(defaultValue = "5") int limit) {
        if (limit < 1 || limit > 10) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "'limit' must be between 1 and 10."));
        }
        String effectivePillar = pillar.isBlank() ? "Go Bites" : pillar;
        try {
            List<GitHubDiscoveryService.DiscoveryCandidate> candidates =
                    discoveryService.previewCandidates(effectivePillar, tone, limit);
            return ResponseEntity.ok(candidates);
        } catch (GitHubMetadataService.DiscoveryDisabledException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "GitHub discovery is disabled."));
        } catch (GitHubMetadataService.DiscoverySearchException ex) {
            String message = ex.getMessage() != null && !ex.getMessage().isBlank()
                    ? ex.getMessage()
                    : "GitHub discovery search failed.";
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", message));
        }
    }

    @PostMapping("/trigger")
    public ResponseEntity<List<GenerationController.CarouselResponse>> triggerDiscovery(
            @RequestParam(defaultValue = "Go Bites") String pillar,
            @RequestParam(defaultValue = "educational") String tone,
            @RequestParam(defaultValue = "2") int limit) {
        List<Job> jobs = discoveryService.discoverAndQueue(pillar, tone, limit);
        boolean dryRun = instagramProperties.isDryRun();
        return ResponseEntity.accepted().body(jobs.stream()
                .map(job -> GenerationController.CarouselResponse.from(job, dryRun))
                .toList());
    }
}
