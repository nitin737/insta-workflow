package com.instaworkflow.api.controller;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.service.GitHubDiscoveryService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/discovery")
public class DiscoveryController {

    private final GitHubDiscoveryService discoveryService;

    public DiscoveryController(GitHubDiscoveryService discoveryService) {
        this.discoveryService = discoveryService;
    }

    @PostMapping("/trigger")
    public ResponseEntity<List<GenerationController.CarouselResponse>> triggerDiscovery(
            @RequestParam(defaultValue = "Go Bites") String pillar,
            @RequestParam(defaultValue = "educational") String tone,
            @RequestParam(defaultValue = "2") int limit) {
        List<Job> jobs = discoveryService.discoverAndQueue(pillar, tone, limit);
        return ResponseEntity.accepted().body(jobs.stream().map(GenerationController.CarouselResponse::from).toList());
    }
}
