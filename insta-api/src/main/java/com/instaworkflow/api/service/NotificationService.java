package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.ThreadsAccount;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private final String webhookUrl;
    private final URI webhookUri;
    private final RestClient restClient;

    @Autowired
    public NotificationService(
            @Value("${app.notifications.webhook-url:}") String webhookUrl,
            @Value("${app.notifications.allow-insecure-http:false}") boolean allowInsecureHttp) {
        this(webhookUrl, allowInsecureHttp, buildDefaultRestClient());
    }

    public NotificationService(String webhookUrl) {
        this(webhookUrl, false, buildDefaultRestClient());
    }

    NotificationService(String webhookUrl, RestClient restClient) {
        this(webhookUrl, false, restClient);
    }

    NotificationService(String webhookUrl, boolean allowInsecureHttp, RestClient restClient) {
        this.webhookUrl = webhookUrl != null ? webhookUrl.trim() : "";
        this.webhookUri = parseWebhookUri(this.webhookUrl, allowInsecureHttp);
        this.restClient = restClient != null ? restClient : buildDefaultRestClient();
    }

    private static URI parseWebhookUri(String raw, boolean allowInsecureHttp) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(raw);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
            boolean schemeAllowed = "https".equals(scheme) || (allowInsecureHttp && "http".equals(scheme));
            if (!schemeAllowed) {
                log.warn("Rejected NOTIFICATION_WEBHOOK_URL with disallowed scheme '{}'; require https:// (or set NOTIFICATION_ALLOW_INSECURE_HTTP=true for local dev).",
                        scheme);
                return null;
            }
            if (uri.getHost() == null || uri.getHost().isBlank()) {
                log.warn("Rejected NOTIFICATION_WEBHOOK_URL with blank host; webhook alerts disabled.");
                return null;
            }
            if (uri.getRawUserInfo() != null && !uri.getRawUserInfo().isBlank()) {
                log.warn("Rejected NOTIFICATION_WEBHOOK_URL containing userinfo; webhook alerts disabled.");
                return null;
            }
            return uri;
        } catch (IllegalArgumentException e) {
            log.warn("Invalid NOTIFICATION_WEBHOOK_URL configured; webhook alerts disabled ({})",
                    e.getClass().getSimpleName());
            return null;
        }
    }

    private static RestClient buildDefaultRestClient() {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        var factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(4));
        return RestClient.builder().requestFactory(factory).build();
    }

    public boolean isConfigured() {
        return webhookUri != null;
    }

    public void notifyJobReady(Job job) {
        if (!isConfigured() || job == null) {
            return;
        }
        MediaFormat format = safeFormat(job);
        String pillar = sanitizeInline((job.getPillar() != null && !job.getPillar().isBlank()) ? job.getPillar() : "default");
        String qa = (job.getQaScore() != null && job.getQaScore() >= 0) ? job.getQaScore() + "/100" : "N/A";
        String aspect = resolveAspectForDisplay(format, job.getAspectRatio());
        String jobId = job.getId() != null ? job.getId().toString() : "unknown";
        String topic = sanitizeInline(job.getTopic());

        String text = switch (format) {
            case CAROUSEL -> """
                    Carousel Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | QA Score: %s
                    Slides: %d | Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(
                    topic,
                    pillar,
                    jobId,
                    qa,
                    job.getImageUrls() != null ? job.getImageUrls().size() : 0,
                    jobId);
            case SINGLE_IMAGE -> """
                    Single Image Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Aspect: %s | QA Score: %s
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(topic, pillar, jobId, aspect, qa, jobId);
            case STORY -> """
                    Story Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Aspect: 9:16 | QA Score: %s
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(topic, pillar, jobId, qa, jobId);
            case REEL -> """
                    Reel Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Duration: %s | Audio: %s
                    Video: %s | Cover: %s
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(
                    topic,
                    pillar,
                    jobId,
                    job.getDurationSeconds() != null ? String.format(Locale.ROOT, "%.1fs", job.getDurationSeconds()) : "N/A",
                    (job.getAudioTrackId() == null || job.getAudioTrackId().isBlank() || "none".equalsIgnoreCase(job.getAudioTrackId()))
                            ? "none (silent)"
                            : sanitizeInline(job.getAudioTrackId()),
                    sanitizeInline(nullToNa(job.getVideoUrl())),
                    sanitizeInline(nullToNa(job.getCoverUrl())),
                    jobId);
            case THREADS_TEXT -> """
                    Threads Text Post Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | Length: %d/500
                    Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(
                    topic,
                    pillar,
                    jobId,
                    job.getThreadsText() != null ? job.getThreadsText().length() : 0,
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
        String error = sanitizeBlock((job.getErrorMessage() != null && !job.getErrorMessage().isBlank())
                ? job.getErrorMessage()
                : "Unknown failure");

        String text = """
                %s Job Failed: *%s*
                Job ID: `%s` | Status: `%s`
                Error: %s
                """.formatted(
                formatLabel(format),
                sanitizeInline(job.getTopic()),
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
        String error = sanitizeBlock((job.getErrorMessage() != null && !job.getErrorMessage().isBlank())
                ? job.getErrorMessage()
                : "Unknown publish failure");
        String mediaId = job.getInstagramMediaId();
        boolean hasMediaId = mediaId != null && !mediaId.isBlank();
        String containerId = job.getInstagramContainerId();
        boolean hasContainer = containerId != null && !containerId.isBlank();

        String guidance;
        if (hasMediaId) {
            guidance = "Published Media ID: `%s` — Meta already returned a published media ID. Reconcile this job as PUBLISHED instead of retrying."
                    .formatted(sanitizeInline(mediaId));
        } else if (hasContainer) {
            guidance = "Container ID: `%s` — Verify on Instagram before retrying. Keep `resetContainer=false` on `POST /api/v1/carousels/%s/retry` to avoid double-posting (if `SCHEDULING_ENABLED=false`, call `/publish-now` after retry)."
                    .formatted(sanitizeInline(containerId), jobId);
        } else {
            guidance = "Retry via: `POST /api/v1/carousels/%s/retry` (if `SCHEDULING_ENABLED=false`, call `/publish-now` after retry)."
                    .formatted(jobId);
        }

        String text = """
                %s Publish Failed: *%s*
                Job ID: `%s` | Status: `%s`
                Error: %s
                %s
                """.formatted(
                formatLabel(format),
                sanitizeInline(job.getTopic()),
                jobId,
                job.getStatus() != null ? job.getStatus().name() : "PUBLISH_FAILED",
                error,
                guidance);

        Map<String, Object> payload = baseJobPayload("PUBLISH_FAILED", format, job, text);
        sendPayload("job " + jobId, payload);
    }

    public boolean notifyAccountTokenStatus(InstagramAccount account, InstagramAccountDerivedStatus status) {
        if (!isConfigured() || account == null || status == null) {
            return false;
        }
        if (status != InstagramAccountDerivedStatus.EXPIRING_SOON && status != InstagramAccountDerivedStatus.EXPIRED) {
            return false;
        }
        String accountId = account.getId() != null ? account.getId().toString() : "unknown";
        String handle = sanitizeInline((account.getHandle() != null && !account.getHandle().isBlank()) ? account.getHandle() : accountId);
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
        payload.put("handle", account.getHandle() != null && !account.getHandle().isBlank() ? account.getHandle() : accountId);
        payload.put("displayName", account.getDisplayName());
        payload.put("accountStatus", status.name());
        payload.put("tokenExpiresAt", account.getTokenExpiresAt() != null ? expiresAt : null);
        payload.put("timestamp", Instant.now().toString());
        return sendPayload("account " + accountId, payload);
    }

    public boolean notifyThreadsAccountTokenStatus(ThreadsAccount account, InstagramAccountDerivedStatus status) {
        if (!isConfigured() || account == null || status == null) {
            return false;
        }
        if (status != InstagramAccountDerivedStatus.EXPIRING_SOON && status != InstagramAccountDerivedStatus.EXPIRED) {
            return false;
        }
        String accountId = account.getId() != null ? account.getId().toString() : "unknown";
        String handle = sanitizeInline((account.getHandle() != null && !account.getHandle().isBlank()) ? account.getHandle() : accountId);
        String expiresAt = account.getTokenExpiresAt() != null ? account.getTokenExpiresAt().toString() : "unknown";
        String event = status == InstagramAccountDerivedStatus.EXPIRED ? "TOKEN_EXPIRED" : "TOKEN_EXPIRING_SOON";
        String heading = status == InstagramAccountDerivedStatus.EXPIRED
                ? "Threads Token EXPIRED"
                : "Threads Token Expiring Soon";

        String text = """
                %s: `%s`
                Account ID: `%s` | Expires At: `%s`
                Rotate token via Studio or `PATCH /api/v1/threads-accounts/%s`
                """.formatted(heading, handle, accountId, expiresAt, accountId);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("event", event);
        payload.put("platform", "THREADS");
        payload.put("text", text);
        payload.put("content", text);
        payload.put("accountId", accountId);
        payload.put("handle", account.getHandle() != null && !account.getHandle().isBlank() ? account.getHandle() : accountId);
        payload.put("displayName", account.getDisplayName());
        payload.put("accountStatus", status.name());
        payload.put("tokenExpiresAt", account.getTokenExpiresAt() != null ? expiresAt : null);
        payload.put("timestamp", Instant.now().toString());
        return sendPayload("threads account " + accountId, payload);
    }

    public boolean notifyAutoQueueAlert(
            String accountHandle,
            String slotLabel,
            String scheduledAtIso,
            String errorCode,
            String errorMessage,
            UUID slotId) {
        if (!isConfigured()) {
            return false;
        }
        String safeHandle = sanitizeInline((accountHandle != null && !accountHandle.isBlank()) ? accountHandle : "unknown");
        String safeSlotLabel = sanitizeInline((slotLabel != null && !slotLabel.isBlank()) ? slotLabel : "slot");
        String safeScheduled = sanitizeInline((scheduledAtIso != null && !scheduledAtIso.isBlank()) ? scheduledAtIso : "unknown");
        String safeCode = sanitizeInline((errorCode != null && !errorCode.isBlank()) ? errorCode : "ERROR");
        String safeError = sanitizeBlock((errorMessage != null && !errorMessage.isBlank()) ? errorMessage : "Auto-Queue slot failed.");
        String slotIdStr = slotId != null ? slotId.toString() : "unknown";

        String guidance = switch (safeCode) {
            case "NO_TOPIC" -> "Add topics to the Daily Auto-Queue backlog or click 'Invent Topic & Generate' on this slot.";
            case "DISCOVERY_FAILED" -> "Check GITHUB_TOKEN / GitHub API availability, or pin a repo topic and click Regenerate.";
            case "AI_QUOTA_EXCEEDED" -> "Gemini API quota reached; wait for quota reset and click Regenerate.";
            default -> "Inspect the slot in Daily Auto-Queue and click Regenerate or Invent Topic & Generate.";
        };

        String text = """
                Auto-Queue Alert (%s): `%s` — %s (%s)
                Slot ID: `%s`
                Error: %s
                Action: %s
                """.formatted(safeCode, safeHandle, safeSlotLabel, safeScheduled, slotIdStr, safeError, guidance);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("event", "AUTO_QUEUE_ALERT");
        payload.put("text", text);
        payload.put("content", text);
        payload.put("slotId", slotId != null ? slotIdStr : null);
        payload.put("accountHandle", accountHandle);
        payload.put("slotLabel", slotLabel);
        payload.put("scheduledAt", scheduledAtIso);
        payload.put("errorCode", errorCode);
        payload.put("errorMessage", errorMessage);
        payload.put("timestamp", Instant.now().toString());
        return sendPayload("auto-queue slot " + slotIdStr, payload);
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
        payload.put("instagramMediaId", job.getInstagramMediaId());
        payload.put("errorMessage", job.getErrorMessage());
        payload.put("timestamp", Instant.now().toString());
        return payload;
    }

    private boolean sendPayload(String contextId, Map<String, Object> rawPayload) {
        if (!isConfigured()) {
            return false;
        }
        try {
            Map<String, Object> sanitized = redactMap(rawPayload);
            restClient.post()
                    .uri(webhookUri)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(sanitized)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (Exception e) {
            String message = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            if (!webhookUrl.isEmpty()) {
                message = message.replace(webhookUrl, "[WEBHOOK_URL]");
            }
            String host = webhookUri.getHost() != null ? webhookUri.getHost() : "unknown-host";
            log.warn("Failed to send webhook notification for {} to {} ({}): {}",
                    contextId, host, e.getClass().getSimpleName(), SecretRedactor.redact(message));
            return false;
        }
    }

    private static Map<String, Object> redactMap(Map<?, ?> source) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<?, ?> entry : source.entrySet()) {
            out.put(String.valueOf(entry.getKey()), sanitizeValue(entry.getValue()));
        }
        return out;
    }

    private static Object sanitizeValue(Object val) {
        if (val instanceof String s) {
            return SecretRedactor.redact(s);
        }
        if (val instanceof Map<?, ?> nestedMap) {
            return redactMap(nestedMap);
        }
        if (val instanceof List<?> list) {
            List<Object> sanitizedList = new ArrayList<>(list.size());
            for (Object item : list) {
                sanitizedList.add(sanitizeValue(item));
            }
            return sanitizedList;
        }
        return val;
    }

    private static String resolveAspectForDisplay(MediaFormat format, String rawAspectRatio) {
        try {
            String resolved = MediaFormat.resolveAspectRatio(format, rawAspectRatio);
            return resolved != null ? resolved : "1:1";
        } catch (IllegalArgumentException ex) {
            return (rawAspectRatio != null && !rawAspectRatio.isBlank()) ? rawAspectRatio.trim() : "1:1";
        }
    }

    private static String sanitizeInline(String value) {
        if (value == null) {
            return "";
        }
        String cleaned = value
                .replace("\r", " ")
                .replace("\n", " ")
                .replace("`", "'")
                .replace("@everyone", "@\u200beveryone")
                .replace("@here", "@\u200bhere")
                .replace("<!", "<\u200b!");
        return SecretRedactor.redact(cleaned);
    }

    private static String sanitizeBlock(String value) {
        if (value == null) {
            return "";
        }
        String cleaned = value
                .replace("`", "'")
                .replace("@everyone", "@\u200beveryone")
                .replace("@here", "@\u200bhere")
                .replace("<!", "<\u200b!");
        return SecretRedactor.redact(cleaned);
    }

    private static String nullToNa(String value) {
        return (value != null && !value.isBlank()) ? value : "N/A";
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
            case THREADS_TEXT -> "Threads Text";
        };
    }

    private static String nullToEmpty(String value) {
        return value != null ? value : "";
    }
}
