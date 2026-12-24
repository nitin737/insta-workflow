package com.instaworkflow.api.controller;

import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.security.AuthenticatedTenant;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.JobEventService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1")
public class GenerationController {

    private final GenerationService generationService;
    private final JobEventService jobEventService;

    public GenerationController(GenerationService generationService, JobEventService jobEventService) {
        this.generationService = generationService;
        this.jobEventService = jobEventService;
    }

    @GetMapping("/carousels")
    public ResponseEntity<List<CarouselResponse>> listJobs(Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        List<Job> jobs = tenant.isAdmin()
                ? generationService.listRecentJobs()
                : generationService.listRecentJobs(tenant.tenantId());
        return ResponseEntity.ok(jobs.stream()
                .map(CarouselResponse::from)
                .toList());
    }

    @PostMapping("/carousels")
    public ResponseEntity<CarouselResponse> generate(
            @Valid @RequestBody GenerationRequest request,
            @RequestParam(defaultValue = "false") boolean sync,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        if (sync) {
            Job job = generationService.processGeneration(request, tenant.tenantId());
            return ResponseEntity.ok(CarouselResponse.from(job));
        }
        Job job = generationService.submitGenerationAsync(request, tenant.tenantId());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(CarouselResponse.from(job));
    }

    @GetMapping("/carousels/{jobId}")
    public ResponseEntity<CarouselResponse> getJobStatus(@PathVariable UUID jobId, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        Job job = tenant.isAdmin()
                ? generationService.getJob(jobId)
                : generationService.getJob(jobId, tenant.tenantId());
        return ResponseEntity.ok(CarouselResponse.from(job));
    }

    @PostMapping("/carousels/{jobId}/approve")
    public ResponseEntity<CarouselResponse> approveJob(
            @PathVariable UUID jobId,
            @RequestBody(required = false) ApprovalRequest request,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        LocalDateTime scheduledAt = request != null ? request.scheduledAt() : null;
        Job job = tenant.isAdmin()
                ? generationService.approveJob(jobId, scheduledAt)
                : generationService.approveJob(jobId, tenant.tenantId(), scheduledAt);
        return ResponseEntity.ok(CarouselResponse.from(job));
    }

    @GetMapping(value = "/carousels/{jobId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamJobEvents(@PathVariable UUID jobId, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        Job job = tenant.isAdmin()
                ? generationService.getJob(jobId)
                : generationService.getJob(jobId, tenant.tenantId());
        return jobEventService.subscribe(jobId, job.getStatus());
    }

    public record ApprovalRequest(LocalDateTime scheduledAt) {
    }

    public record CarouselResponse(
            String status,
            List<String> imageUrls,
            String pdfUrl,
            String jobId,
            Long tenantId,
            String topic,
            String caption,
            String hashtags,
            String carouselJson,
            Integer qaScore,
            String qaNotes,
            LocalDateTime scheduledAt,
            String errorMessage) {

        public static CarouselResponse from(Job job) {
            return new CarouselResponse(
                    job.getStatus().name(),
                    job.getImageUrls(),
                    job.getPdfUrl(),
                    job.getId().toString(),
                    job.getTenantId(),
                    job.getTopic(),
                    job.getCaption(),
                    job.getHashtags(),
                    job.getCarouselJson(),
                    job.getQaScore(),
                    job.getQaNotes(),
                    job.getScheduledAt(),
                    job.getErrorMessage());
        }
    }

    @GetMapping("/carousels/json")
    public ResponseEntity<CarouselData> getCarouselJSON(
            @RequestParam String topic,
            @RequestParam(defaultValue = "default") String pillar,
            @RequestParam(defaultValue = "default") String tone,
            @RequestParam(required = false) String targetDate) {
        GenerationRequest request = GenerationRequest.builder()
                .topic(topic)
                .pillar(pillar)
                .tone(tone)
                .targetDate(targetDate)
                .build();
        CarouselData data = generationService.generateCarouselJSON(request);
        return ResponseEntity.ok(data);
    }
}
