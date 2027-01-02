package com.instaworkflow.api.controller;

import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.AccountCredentialException;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.ThreadsTextHelper;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/carousels")
public class ThreadsPublishController {

    private final JobRepository jobRepository;
    private final PublisherScheduler publisherScheduler;
    private final ThreadsProperties threadsProperties;

    public ThreadsPublishController(
            JobRepository jobRepository,
            PublisherScheduler publisherScheduler,
            ThreadsProperties threadsProperties) {
        this.jobRepository = jobRepository;
        this.publisherScheduler = publisherScheduler;
        this.threadsProperties = threadsProperties;
    }

    @PostMapping("/{jobId}/publish-threads")
    public ResponseEntity<?> publishToThreads(
            @PathVariable UUID jobId,
            @RequestBody(required = false) PublishThreadsRequest request) {
        Job job = jobRepository.findById(jobId).orElse(null);
        if (job == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Job '" + jobId + "' was not found."));
        }
        if ("STORY".equalsIgnoreCase(job.getMediaFormat())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "STORY format is not supported on Threads."));
        }
        if (job.getThreadsStatus() == ThreadsPublishStatus.PUBLISHING) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Job '" + jobId + "' is already publishing to Threads."));
        }

        try {
            if (request != null && request.text() != null && !request.text().isBlank()) {
                ThreadsTextHelper.validateExplicitText(request.text(), true);
                job.setThreadsText(request.text().trim());
            } else {
                boolean requireText = "THREADS_TEXT".equalsIgnoreCase(job.getMediaFormat());
                ThreadsTextHelper.resolveTextForPublish(job.getThreadsText(), job.getCaption(), requireText);
            }
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }

        if (request != null && request.threadsAccountId() != null) {
            job.setThreadsAccountId(request.threadsAccountId());
        }
        job.setPublishToThreads(true);
        job.setThreadsErrorMessage(null);

        if (Boolean.TRUE.equals(request != null ? request.queueOnly() : null)) {
            if (Boolean.TRUE.equals(request.markPending())) {
                job.setThreadsStatus(ThreadsPublishStatus.PENDING);
            }
            jobRepository.save(job);
            return ResponseEntity.ok(toResponse(job));
        }

        job.setThreadsStatus(ThreadsPublishStatus.PENDING);
        jobRepository.save(job);

        try {
            Job updated = publisherScheduler.publishJobToThreads(job, true);
            return ResponseEntity.ok(toResponse(updated));
        } catch (AccountCredentialException ex) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
    }

    @PostMapping("/{jobId}/retry-threads")
    public ResponseEntity<?> retryThreads(
            @PathVariable UUID jobId,
            @RequestParam(defaultValue = "false") boolean resetContainer) {
        Job job = jobRepository.findById(jobId).orElse(null);
        if (job == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Job '" + jobId + "' was not found."));
        }
        if (job.getThreadsStatus() != ThreadsPublishStatus.PUBLISH_FAILED) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Job '" + jobId + "' Threads status is not PUBLISH_FAILED."));
        }
        job.setThreadsStatus(ThreadsPublishStatus.PENDING);
        job.setThreadsErrorMessage(null);
        if (resetContainer) {
            job.setThreadsContainerId(null);
        }
        jobRepository.save(job);
        return ResponseEntity.ok(toResponse(job));
    }

    @PatchMapping("/{jobId}/threads-text")
    public ResponseEntity<?> updateThreadsText(
            @PathVariable UUID jobId,
            @RequestBody(required = false) UpdateThreadsTextRequest request) {
        Job job = jobRepository.findById(jobId).orElse(null);
        if (job == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Job '" + jobId + "' was not found."));
        }
        if (job.getThreadsStatus() == ThreadsPublishStatus.PUBLISHING
                || job.getThreadsStatus() == ThreadsPublishStatus.PUBLISHED) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Cannot edit Threads text while status is " + job.getThreadsStatus() + "."));
        }
        String rawText = request != null ? request.text() : null;
        boolean requireNonBlank = "THREADS_TEXT".equalsIgnoreCase(job.getMediaFormat());
        try {
            ThreadsTextHelper.validateExplicitText(rawText, requireNonBlank);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", SecretRedactor.redact(ex.getMessage())));
        }
        job.setThreadsText(rawText == null || rawText.isBlank() ? null : rawText.trim());
        jobRepository.save(job);
        return ResponseEntity.ok(toResponse(job));
    }

    private Map<String, Object> toResponse(Job job) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("jobId", job.getId().toString());
        body.put("instagramStatus", job.getStatus() != null ? job.getStatus().name() : null);
        body.put("publishToThreads", job.isPublishToThreads());
        body.put("threadsAccountId", job.getThreadsAccountId());
        body.put("threadsStatus", job.getThreadsStatus() != null ? job.getThreadsStatus().name() : null);
        body.put("threadsContainerId", job.getThreadsContainerId());
        body.put("threadsMediaId", job.getThreadsMediaId());
        body.put("threadsText", job.getThreadsText());
        body.put("threadsErrorMessage", SecretRedactor.redact(job.getThreadsErrorMessage()));
        body.put("threadsDryRun", threadsProperties != null && threadsProperties.isDryRun());
        return body;
    }

    public record PublishThreadsRequest(
            UUID threadsAccountId,
            String text,
            Boolean queueOnly,
            Boolean markPending) {}

    public record UpdateThreadsTextRequest(String text) {}
}
