package com.instaworkflow.api.controller;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.dto.RepurposeRequest;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.JobConflictException;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.VideoRendererUnavailableException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.instaworkflow.api.util.TimestampParser;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1")
public class GenerationController {

    private static final long DEFAULT_TENANT_ID = 1L;

    private final GenerationService generationService;
    private final JobEventService jobEventService;
    private final InstagramProperties instagramProperties;

    public GenerationController(
            GenerationService generationService,
            JobEventService jobEventService,
            InstagramProperties instagramProperties) {
        this.generationService = generationService;
        this.jobEventService = jobEventService;
        this.instagramProperties = instagramProperties;
    }

    @GetMapping("/carousels")
    public ResponseEntity<?> listJobs(
            @RequestParam(value = "from", required = false) String from,
            @RequestParam(value = "to", required = false) String to,
            @RequestParam(value = "tz", required = false) String tz,
            @RequestParam(value = "instagramAccountId", required = false) UUID instagramAccountId) {
        boolean hasFrom = from != null && !from.isBlank();
        boolean hasTo = to != null && !to.isBlank();
        boolean dryRun = instagramProperties.isDryRun();

        if (!hasFrom && !hasTo) {
            List<Job> jobs = instagramAccountId != null
                    ? generationService.listRecentJobs(DEFAULT_TENANT_ID, instagramAccountId)
                    : generationService.listRecentJobs();
            return ResponseEntity.ok(jobs.stream()
                    .map(job -> CarouselResponse.from(job, dryRun))
                    .toList());
        }

        if (hasFrom != hasTo) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Both 'from' and 'to' query parameters are required when filtering by date range."));
        }

        final Instant fromInstant;
        final Instant toInstant;
        try {
            ZoneId dateZone = TimestampParser.parseZoneIdOrUtc(tz);
            fromInstant = TimestampParser.parseRangeBound(from, "from", dateZone);
            toInstant = TimestampParser.parseRangeBound(to, "to", dateZone);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }

        if (!fromInstant.isBefore(toInstant)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "'from' must be strictly before 'to'."));
        }

        List<Job> jobs = instagramAccountId != null
                ? generationService.listJobsInRange(DEFAULT_TENANT_ID, instagramAccountId, fromInstant, toInstant)
                : generationService.listJobsInRange(fromInstant, toInstant);
        return ResponseEntity.ok(jobs.stream()
                .map(job -> CarouselResponse.from(job, dryRun))
                .toList());
    }

    @PostMapping("/carousels")
    public ResponseEntity<?> generate(
            @Valid @RequestBody GenerationRequest request,
            @RequestParam(defaultValue = "false") boolean sync) {
        try {
            DeckFormat format = DeckFormat.parseOrDefault(request.deckFormat());
            DeckFormat.resolveSlideCount(format, request.slideCount());
            MediaFormat mediaFormat = MediaFormat.parseOrDefault(request.mediaFormat());
            MediaFormat.resolveAspectRatio(mediaFormat, request.aspectRatio());
            boolean dryRun = instagramProperties.isDryRun();
            if (sync) {
                Job job = generationService.processGeneration(request, DEFAULT_TENANT_ID);
                return ResponseEntity.ok(CarouselResponse.from(job, dryRun));
            }
            Job job = generationService.submitGenerationAsync(request, DEFAULT_TENANT_ID);
            return ResponseEntity.status(HttpStatus.ACCEPTED).body(CarouselResponse.from(job, dryRun));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @PostMapping(value = "/carousels/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadCarousel(
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            @RequestParam(value = "cover", required = false) MultipartFile cover,
            @RequestParam(value = "topic", required = false) String topic,
            @RequestParam(value = "caption", required = false) String caption,
            @RequestParam(value = "hashtags", required = false) String hashtags,
            @RequestParam(value = "scheduledAt", required = false) String scheduledAt,
            @RequestParam(value = "approveImmediately", defaultValue = "false") boolean approveImmediately,
            @RequestParam(value = "brandKitId", required = false) String brandKitId,
            @RequestParam(value = "instagramAccountId", required = false) UUID instagramAccountId,
            @RequestParam(value = "mediaFormat", required = false) String mediaFormat,
            @RequestParam(value = "aspectRatio", required = false) String aspectRatio,
            @RequestParam(value = "audioTrackId", required = false) String audioTrackId,
            @RequestParam(value = "pillar", required = false) String pillar,
            @RequestParam(value = "tone", required = false) String tone) {
        try {
            Job job = generationService.createUploadedJob(
                    files,
                    cover,
                    topic,
                    caption,
                    hashtags,
                    scheduledAt,
                    approveImmediately,
                    DEFAULT_TENANT_ID,
                    brandKitId,
                    instagramAccountId,
                    mediaFormat,
                    aspectRatio,
                    audioTrackId,
                    pillar,
                    tone);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(CarouselResponse.from(job, instagramProperties.isDryRun()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (VideoRendererUnavailableException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @GetMapping("/carousels/{jobId}")
    public ResponseEntity<CarouselResponse> getJobStatus(@PathVariable UUID jobId) {
        Job job = generationService.getJob(jobId);
        return ResponseEntity.ok(CarouselResponse.from(job, instagramProperties.isDryRun()));
    }

    @PostMapping("/carousels/{jobId}/repurpose")
    public ResponseEntity<?> repurposeJob(
            @PathVariable UUID jobId,
            @RequestBody(required = false) RepurposeRequest request) {
        try {
            Job job = generationService.repurposeJob(jobId, request, DEFAULT_TENANT_ID);
            HttpStatus status = MediaFormat.parseOrDefault(job.getMediaFormat()).isReel()
                    ? HttpStatus.ACCEPTED
                    : HttpStatus.CREATED;
            return ResponseEntity.status(status)
                    .body(CarouselResponse.from(job, instagramProperties.isDryRun()));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @PostMapping("/carousels/{jobId}/approve")
    public ResponseEntity<?> approveJob(
            @PathVariable UUID jobId,
            @RequestBody(required = false) ApprovalRequest request) {
        try {
            Instant scheduledAt = request != null
                    ? TimestampParser.parseOptionalInstant(request.scheduledAt(), "scheduledAt")
                    : null;
            Job job = generationService.approveJob(jobId, scheduledAt);
            return ResponseEntity.ok(CarouselResponse.from(job, instagramProperties.isDryRun()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @PostMapping("/carousels/{jobId}/publish-now")
    public ResponseEntity<?> publishNow(@PathVariable UUID jobId) {
        try {
            Job job = generationService.publishNow(jobId);
            return ResponseEntity.ok(CarouselResponse.from(job, instagramProperties.isDryRun()));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @PostMapping("/carousels/{jobId}/retry")
    public ResponseEntity<?> retryJob(
            @PathVariable UUID jobId,
            @RequestParam(defaultValue = "false") boolean resetContainer) {
        try {
            Job job = generationService.retryJob(jobId, resetContainer);
            return ResponseEntity.ok(CarouselResponse.from(job, instagramProperties.isDryRun()));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @PostMapping("/carousels/{jobId}/unapprove")
    public ResponseEntity<?> unapproveJob(
            @PathVariable UUID jobId,
            @RequestBody(required = false) UnapproveRequest request) {
        boolean clearSchedule = request == null || request.clearSchedule() == null || request.clearSchedule();
        try {
            Job job = generationService.unapproveJob(jobId, DEFAULT_TENANT_ID, clearSchedule);
            return ResponseEntity.ok(CarouselResponse.from(job, instagramProperties.isDryRun()));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (JobConflictException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "error", SecretRedactor.redact(ex.getMessage()),
                            "code", ex.getCode(),
                            "status", ex.getCurrentStatus().name()));
        }
    }

    @DeleteMapping("/carousels/{jobId}")
    public ResponseEntity<?> deleteJob(
            @PathVariable UUID jobId,
            @RequestParam(defaultValue = "true") boolean cleanupAssets) {
        try {
            generationService.deleteJob(jobId, DEFAULT_TENANT_ID, cleanupAssets);
            return ResponseEntity.noContent().build();
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (JobConflictException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "error", SecretRedactor.redact(ex.getMessage()),
                            "code", ex.getCode(),
                            "status", ex.getCurrentStatus().name()));
        }
    }

    @PostMapping("/carousels/bulk-delete")
    public ResponseEntity<?> bulkDeleteJobs(@RequestBody(required = false) BulkDeleteJobsRequest request) {
        if (request == null || request.jobIds() == null || request.jobIds().isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "'jobIds' must contain at least 1 job ID."));
        }
        LinkedHashSet<UUID> uniqueIds = new LinkedHashSet<>();
        for (UUID id : request.jobIds()) {
            if (id != null) {
                uniqueIds.add(id);
            }
        }
        if (uniqueIds.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "'jobIds' must contain at least 1 valid UUID."));
        }
        if (uniqueIds.size() > 50) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "'jobIds' cannot exceed 50 unique jobs per bulk delete request."));
        }
        boolean cleanupAssets = request.cleanupAssets() == null || request.cleanupAssets();
        List<String> deletedIds = new ArrayList<>();
        List<SkippedJob> skipped = new ArrayList<>();
        for (UUID jobId : uniqueIds) {
            try {
                generationService.deleteJob(jobId, DEFAULT_TENANT_ID, cleanupAssets);
                deletedIds.add(jobId.toString());
            } catch (NoSuchElementException ex) {
                skipped.add(new SkippedJob(jobId.toString(), "Job not found.", null));
            } catch (JobConflictException ex) {
                skipped.add(new SkippedJob(
                        jobId.toString(),
                        SecretRedactor.redact(ex.getMessage()),
                        ex.getCurrentStatus().name()));
            }
        }
        return ResponseEntity.ok(new BulkDeleteJobsResponse(deletedIds, skipped));
    }

    public record BulkDeleteJobsRequest(List<UUID> jobIds, Boolean cleanupAssets) {
    }

    public record SkippedJob(String jobId, String reason, String status) {
    }

    public record BulkDeleteJobsResponse(List<String> deletedIds, List<SkippedJob> skipped) {
    }

    @GetMapping(value = "/carousels/{jobId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamJobEvents(@PathVariable UUID jobId) {
        Job job = generationService.getJob(jobId);
        return jobEventService.subscribe(jobId, job.getStatus());
    }

    public record ApprovalRequest(String scheduledAt) {
    }

    public record UnapproveRequest(Boolean clearSchedule) {
    }

    public record CarouselResponse(
            String status,
            List<String> imageUrls,
            String pdfUrl,
            String jobId,
            Long tenantId,
            String brandKitId,
            UUID instagramAccountId,
            String mediaFormat,
            UUID sourceJobId,
            String aspectRatio,
            String topic,
            String caption,
            String hashtags,
            String carouselJson,
            Integer qaScore,
            String qaNotes,
            Instant scheduledAt,
            String errorMessage,
            String instagramContainerId,
            String instagramMediaId,
            boolean dryRun,
            Instant createdAt,
            String videoUrl,
            String coverUrl,
            Double durationSeconds,
            Long videoSizeBytes,
            String audioTrackId,
            String reelSpecJson,
            boolean publishToThreads,
            UUID threadsAccountId,
            String threadsStatus,
            String threadsText,
            String threadsMediaId,
            String threadsErrorMessage) {

        public static CarouselResponse from(Job job, boolean dryRun) {
            return new CarouselResponse(
                    job.getStatus().name(),
                    job.getImageUrls(),
                    job.getPdfUrl(),
                    job.getId().toString(),
                    job.getTenantId(),
                    job.getBrandKitId(),
                    job.getInstagramAccountId(),
                    MediaFormat.defaultIfNull(job.getMediaFormat()),
                    job.getSourceJobId(),
                    job.getAspectRatio(),
                    job.getTopic(),
                    job.getCaption(),
                    job.getHashtags(),
                    job.getCarouselJson(),
                    job.getQaScore(),
                    job.getQaNotes(),
                    job.getScheduledAt(),
                    SecretRedactor.redact(job.getErrorMessage()),
                    job.getInstagramContainerId(),
                    job.getInstagramMediaId(),
                    dryRun,
                    job.getCreatedAt(),
                    job.getVideoUrl(),
                    job.getCoverUrl(),
                    job.getDurationSeconds(),
                    job.getVideoSizeBytes(),
                    job.getAudioTrackId(),
                    job.getReelSpecJson(),
                    job.isPublishToThreads(),
                    job.getThreadsAccountId(),
                    job.getThreadsStatus() != null ? job.getThreadsStatus().name() : null,
                    job.getThreadsText(),
                    job.getThreadsMediaId(),
                    SecretRedactor.redact(job.getThreadsErrorMessage()));
        }
    }

    @GetMapping("/carousels/json")
    public ResponseEntity<?> getCarouselJSON(
            @RequestParam String topic,
            @RequestParam(defaultValue = "default") String pillar,
            @RequestParam(defaultValue = "default") String tone,
            @RequestParam(required = false) String targetDate,
            @RequestParam(required = false) String deckFormat,
            @RequestParam(required = false) Integer slideCount) {
        try {
            DeckFormat format = DeckFormat.parseOrDefault(deckFormat);
            DeckFormat.resolveSlideCount(format, slideCount);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
        GenerationRequest request = GenerationRequest.builder()
                .topic(topic)
                .pillar(pillar)
                .tone(tone)
                .targetDate(targetDate)
                .deckFormat(deckFormat)
                .slideCount(slideCount)
                .build();
        CarouselData data = generationService.generateCarouselJSON(request);
        return ResponseEntity.ok(data);
    }
}
