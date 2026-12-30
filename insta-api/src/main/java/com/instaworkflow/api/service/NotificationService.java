package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.Job;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private final String webhookUrl;
    private final RestClient restClient;

    @Autowired
    public NotificationService(@Value("${app.notifications.webhook-url:}") String webhookUrl) {
        this(webhookUrl, buildDefaultRestClient());
    }

    NotificationService(String webhookUrl, RestClient restClient) {
        this.webhookUrl = webhookUrl != null ? webhookUrl.trim() : "";
        this.restClient = restClient != null ? restClient : buildDefaultRestClient();
    }

    private static RestClient buildDefaultRestClient() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(4000);
        return RestClient.builder().requestFactory(factory).build();
    }

    public boolean isConfigured() {
        return !webhookUrl.isEmpty();
    }

    public void notifyJobReady(Job job) {
        if (!isConfigured() || job == null) {
            return;
        }
        MediaFormat format = safeFormat(job);
        String pillar = (job.getPillar() != null && !job.getPillar().isBlank()) ? job.getPillar() : "default";
        String qa = job.getQaScore() != null ? job.getQaScore() + "/100" : "N/A";
        String aspect = job.getAspectRatio() != null && !job.getAspectRatio().isBlank() ? job.getAspectRatio() : "1:1";
        String jobId = job.getId() != null ? job.getId().toString() : "unknown";

        String text = switch (format) {
            case CAROUSEL -> """
                    Carousel Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | QA Score: %s
                    Slides: %d | Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(
                    nullToEmpty(job.getTopic()),
                    pillar,
                    jobId,
                    qa,
                    job.getImageUrls() != null ? job.getImageUrls().size() : 0,
                    jobId);
            case SINGLE_IMAGE -> """
                    Single Image Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Aspect: %s | QA Score: %s
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(nullToEmpty(job.getTopic()), pillar, jobId, aspect, qa, jobId);
            case STORY -> """
                    Story Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Aspect: 9:16 | QA Score: %s
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(nullToEmpty(job.getTopic()), pillar, jobId, qa, jobId);
            case REEL -> """
                    Reel Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Duration: %s | Audio: %s
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(
                    nullToEmpty(job.getTopic()),
                    pillar,
                    jobId,
                    job.getDurationSeconds() != null ? "%.1fs".formatted(job.getDurationSeconds()) : "N/A",
                    (job.getAudioTrackId() == null || job.getAudioTrackId().isBlank() || "none".equalsIgnoreCase(job.getAudioTrackId()))
                            ? "none (silent)"
                            : job.getAudioTrackId(),
                    jobId);
        };

        Map<String, Object> payload = baseJobPayload("JOB_READY", format, job, text);
        sendPayload("job " + jobId, payload);
    }

    public void notifyJobFailed(Job job) {
        if (!isConfigured() || job == null) {
            return;
        }
        MediaFormat format = safeFormat(job);
        String jobId = job.getId() != null ? job.getId().toString() : "unknown";
        String error = (job.getErrorMessage() != null && !job.getErrorMessage().isBlank())
                ? job.getErrorMessage()
                : "Unknown failure";

        String text = """
                %s Job Failed: *%s*
                Job ID: `%s` | Status: `%s`
                Error: %s
                """.formatted(
                formatLabel(format),
                nullToEmpty(job.getTopic()),
                jobId,
                job.getStatus() != null ? job.getStatus().name() : "FAILED",
                error);

        Map<String, Object> payload = baseJobPayload("JOB_FAILED", format, job, text);
        sendPayload("job " + jobId, payload);
    }

    public void notifyPublishFailed(Job job) {
        if (!isConfigured() || job == null) {
            return;
        }
        MediaFormat format = safeFormat(job);
        String jobId = job.getId() != null ? job.getId().toString() : "unknown";
        String error = (job.getErrorMessage() != null && !job.getErrorMessage().isBlank())
                ? job.getErrorMessage()
                : "Unknown publish failure";
        String containerId = job.getInstagramContainerId();
        boolean hasContainer = containerId != null && !containerId.isBlank();

        String guidance = hasContainer
                ? "Container ID: `%s` — Verify on Instagram before retrying. Keep `resetContainer=false` on `POST /api/v1/carousels/%s/retry` to avoid double-posting."
                        .formatted(containerId, jobId)
                : "Retry via: `POST /api/v1/carousels/%s/retry`".formatted(jobId);

        String text = """
                %s Publish Failed: *%s*
                Job ID: `%s` | Status: `%s`
                Error: %s
                %s
                """.formatted(
                formatLabel(format),
                nullToEmpty(job.getTopic()),
                jobId,
                job.getStatus() != null ? job.getStatus().name() : "PUBLISH_FAILED",
                error,
                guidance);

        Map<String, Object> payload = baseJobPayload("PUBLISH_FAILED", format, job, text);
        sendPayload("job " + jobId, payload);
    }

    public void notifyAccountTokenStatus(InstagramAccount account, InstagramAccountDerivedStatus status) {
        if (!isConfigured() || account == null || status == null) {
            return;
        }
        if (status != InstagramAccountDerivedStatus.EXPIRING_SOON && status != InstagramAccountDerivedStatus.EXPIRED) {
            return;
        }
        String accountId = account.getId() != null ? account.getId().toString() : "unknown";
        String handle = (account.getHandle() != null && !account.getHandle().isBlank()) ? account.getHandle() : accountId;
        String expiresAt = account.getTokenExpiresAt() != null ? account.getTokenExpiresAt().toString() : "unknown";
        String event = status == InstagramAccountDerivedStatus.EXPIRED ? "TOKEN_EXPIRED" : "TOKEN_EXPIRING_SOON";
        String heading = status == InstagramAccountDerivedStatus.EXPIRED
                ? "Instagram Token EXPIRED"
                : "Instagram Token Expiring Soon";

        String text = """
                %s: `%s`
                Account ID: `%s` | Expires At: `%s`
                Rotate token via Studio or `PATCH /api/v1/instagram-accounts/%s`
                """.formatted(heading, handle, accountId, expiresAt, accountId);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("event", event);
        payload.put("text", text);
        payload.put("content", text);
        payload.put("accountId", accountId);
        payload.put("handle", handle);
        payload.put("displayName", account.getDisplayName());
        payload.put("accountStatus", status.name());
        payload.put("tokenExpiresAt", account.getTokenExpiresAt() != null ? expiresAt : null);
        payload.put("timestamp", Instant.now().toString());
        sendPayload("account " + accountId, payload);
    }

    private Map<String, Object> baseJobPayload(String event, MediaFormat format, Job job, String text) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("event", event);
        payload.put("text", text);
        payload.put("content", text);
        payload.put("jobId", job.getId() != null ? job.getId().toString() : null);
        payload.put("status", job.getStatus() != null ? job.getStatus().name() : null);
        payload.put("mediaFormat", format.name());
        payload.put("aspectRatio", job.getAspectRatio());
        payload.put("imageUrls", job.getImageUrls() != null ? job.getImageUrls() : List.of());
        payload.put("videoUrl", job.getVideoUrl());
        payload.put("coverUrl", job.getCoverUrl());
        payload.put("instagramContainerId", job.getInstagramContainerId());
        payload.put("errorMessage", job.getErrorMessage());
        payload.put("timestamp", Instant.now().toString());
        return payload;
    }

    private void sendPayload(String contextId, Map<String, Object> rawPayload) {
        if (!isConfigured()) {
            return;
        }
        try {
            Map<String, Object> sanitized = redactMap(rawPayload);
            restClient.post()
                    .uri(webhookUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(sanitized)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            log.warn("Failed to send webhook notification for {}: {}", contextId, SecretRedactor.redact(e.getMessage()));
        }
    }

    private static Map<String, Object> redactMap(Map<String, Object> source) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : source.entrySet()) {
            Object val = entry.getValue();
            if (val instanceof String s) {
                out.put(entry.getKey(), SecretRedactor.redact(s));
            } else if (val instanceof List<?> list) {
                List<Object> sanitizedList = list.stream()
                        .map(item -> item instanceof String s ? SecretRedactor.redact(s) : item)
                        .toList();
                out.put(entry.getKey(), sanitizedList);
            } else {
                out.put(entry.getKey(), val);
            }
        }
        return out;
    }

    private static MediaFormat safeFormat(Job job) {
        try {
            return MediaFormat.parseOrDefault(job.getMediaFormat());
        } catch (IllegalArgumentException ex) {
            return MediaFormat.CAROUSEL;
        }
    }

    private static String formatLabel(MediaFormat format) {
        return switch (format) {
            case CAROUSEL -> "Carousel";
            case SINGLE_IMAGE -> "Single Image";
            case STORY -> "Story";
            case REEL -> "Reel";
        };
    }

    private static String nullToEmpty(String value) {
        return value != null ? value : "";
    }
}
