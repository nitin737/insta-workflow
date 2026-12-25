package com.instaworkflow.api.controller;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.service.GitHubDiscoveryService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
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
