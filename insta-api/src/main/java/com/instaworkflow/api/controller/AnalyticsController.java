package com.instaworkflow.api.controller;

import com.instaworkflow.api.dto.CreatePostInsightRequest;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.service.AnalyticsService;
import com.instaworkflow.api.service.SecretRedactor;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/summary")
    public ResponseEntity<AnalyticsService.AnalyticsSummary> getSummary(
            @RequestParam(value = "instagramAccountId", required = false) UUID instagramAccountId,
            @RequestParam(value = "threadsAccountId", required = false) UUID threadsAccountId,
            @RequestParam(value = "from", required = false) String from,
            @RequestParam(value = "to", required = false) String to,
            @RequestParam(value = "tz", required = false) String tz,
            @RequestParam(value = "platform", required = false) String platform) {
        return ResponseEntity.ok(analyticsService.getSummary(instagramAccountId, threadsAccountId, from, to, tz, platform));
    }

    @GetMapping("/trends")
    public ResponseEntity<List<AnalyticsService.TrendBucket>> getTrends(
            @RequestParam(value = "instagramAccountId", required = false) UUID instagramAccountId,
            @RequestParam(value = "threadsAccountId", required = false) UUID threadsAccountId,
            @RequestParam(value = "from", required = false) String from,
            @RequestParam(value = "to", required = false) String to,
            @RequestParam(value = "tz", required = false) String tz,
            @RequestParam(value = "platform", required = false) String platform) {
        return ResponseEntity.ok(analyticsService.getTrends(instagramAccountId, threadsAccountId, from, to, tz, platform));
    }

    @GetMapping("/posts")
    public ResponseEntity<List<AnalyticsService.AnalyticsPostRow>> getPosts(
            @RequestParam(value = "instagramAccountId", required = false) UUID instagramAccountId,
            @RequestParam(value = "threadsAccountId", required = false) UUID threadsAccountId,
            @RequestParam(value = "pillar", required = false) String pillar,
            @RequestParam(value = "tone", required = false) String tone,
            @RequestParam(value = "mediaFormat", required = false) String mediaFormat,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "dir", required = false) String dir,
            @RequestParam(value = "from", required = false) String from,
            @RequestParam(value = "to", required = false) String to,
            @RequestParam(value = "tz", required = false) String tz,
            @RequestParam(value = "platform", required = false) String platform) {
        return ResponseEntity.ok(analyticsService.getPostMetrics(
                instagramAccountId, threadsAccountId, pillar, tone, mediaFormat, sort, dir, from, to, tz, platform));
    }

    @GetMapping("/recommended-pillar")
    public ResponseEntity<Map<String, String>> getRecommendedPillar(
            @RequestParam(required = false) List<String> candidates) {
        return ResponseEntity.ok(Map.of("recommendedPillar", analyticsService.recommendNextPillar(candidates)));
    }

    @PostMapping("/insights")
    public ResponseEntity<PostInsight> recordInsight(
            @RequestBody(required = false) CreatePostInsightRequest request) {
        return ResponseEntity.ok(analyticsService.recordManualInsight(request));
    }

    @PostMapping("/collect")
    public ResponseEntity<AnalyticsService.CollectionResult> collectInsights() {
        return ResponseEntity.ok(analyticsService.collectInsights());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException ex) {
        return badRequest(ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        String name = ex.getName() != null ? ex.getName() : "parameter";
        String value = ex.getValue() != null ? String.valueOf(ex.getValue()) : "null";
        return badRequest("Invalid '" + name + "' value '" + value + "'.");
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadableBody() {
        return badRequest("Invalid JSON request body.");
    }

    private static ResponseEntity<Map<String, String>> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(message)));
    }
}
