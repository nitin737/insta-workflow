package com.instaworkflow.api.controller;

import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.service.AnalyticsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/summary")
    public ResponseEntity<AnalyticsService.AnalyticsSummary> getSummary() {
        return ResponseEntity.ok(analyticsService.getSummary());
    }

    @GetMapping("/recommended-pillar")
    public ResponseEntity<Map<String, String>> getRecommendedPillar(
            @RequestParam(required = false) List<String> candidates) {
        return ResponseEntity.ok(Map.of("recommendedPillar", analyticsService.recommendNextPillar(candidates)));
    }

    @PostMapping("/insights")
    public ResponseEntity<PostInsight> recordInsight(@RequestBody PostInsight insight) {
        return ResponseEntity.ok(analyticsService.recordManualInsight(insight));
    }
}
