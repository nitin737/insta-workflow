package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.repository.JobRepository;
import io.github.resilience4j.retry.annotation.Retry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class ThreadsPublisherService {

    private static final Logger log = LoggerFactory.getLogger(ThreadsPublisherService.class);

    private final ThreadsProperties properties;
    private final RestClient restClient;
    private final JobRepository jobRepository;
    private final ThreadsCredentialResolver credentialResolver;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public ThreadsPublisherService(
            ThreadsProperties properties,
            JobRepository jobRepository,
            ThreadsCredentialResolver credentialResolver) {
        this(properties, buildRestClient(properties), jobRepository, credentialResolver);
    }

    ThreadsPublisherService(
            ThreadsProperties properties,
            RestClient restClient,
            JobRepository jobRepository,
            ThreadsCredentialResolver credentialResolver) {
        this.properties = properties;
        this.restClient = restClient;
        this.jobRepository = jobRepository;
        this.credentialResolver = credentialResolver != null
                ? credentialResolver
                : new ThreadsCredentialResolver(null, null, null, properties);
    }

    private static RestClient buildRestClient(ThreadsProperties properties) {
        String baseUrl = properties.getApiUrl() != null && !properties.getApiUrl().isBlank()
                ? properties.getApiUrl().trim()
                : ThreadsProperties.DEFAULT_API_URL;
        return RestClient.builder().baseUrl(baseUrl).build();
    }

    public boolean isDryRun() {
        return properties.isDryRun();
    }

    @Retry(name = "threads")
    public void publish(Job job) {
        if (job == null) {
            throw new IllegalArgumentException("Job is required for Threads publishing.");
        }
        String rawFormat = job.getMediaFormat() == null || job.getMediaFormat().isBlank()
                ? "CAROUSEL"
                : job.getMediaFormat().trim().toUpperCase(Locale.ROOT);

        log.info("Starting Threads publish process for job ID: {} (format={}, dryRun={})",
                job.getId(), rawFormat, properties.isDryRun());

        switch (rawFormat) {
            case "STORY" -> throw new IllegalArgumentException("STORY format is not supported on Threads.");
            case "CAROUSEL" -> publishCarouselOrSingleImage(job);
            case "SINGLE_IMAGE" -> publishSingleImage(job);
            case "REEL" -> publishVideo(job);
            case "THREADS_TEXT" -> publishText(job);
            default -> throw new IllegalArgumentException("Unsupported format for Threads publishing: " + rawFormat);
        }
    }

    private void publishCarouselOrSingleImage(Job job) {
        List<String> imageUrls = validateHttpsImageUrls(job);
        if (imageUrls.size() == 1) {
            publishSingleImageInternal(job, imageUrls.get(0));
            return;
        }
        String text = ThreadsTextHelper.resolveTextForPublish(job.getThreadsText(), job.getCaption(), false);

        if (shouldShortCircuitAlreadyPublished(job)) {
            return;
        }

        ThreadsCredentialResolver.ResolvedCredentials credentials =
                credentialResolver.resolveForJob(job, properties.isDryRun());

        if (properties.isDryRun()) {
            log.info("[DRY RUN] Validated Threads CAROUSEL payload for job ID: {} "
                            + "(account={}, slides={}, existingContainerId={}, textLength={}). Skipping threads_publish.",
                    job.getId(),
                    accountLabel(credentials),
                    imageUrls.size(),
                    job.getThreadsContainerId(),
                    text.length());
            return;
        }

        String userId = requireThreadsUserId(job, credentials);
        String accessToken = credentials.accessToken();

        try {
            String containerId = job.getThreadsContainerId();
            if (containerId == null || containerId.isBlank()) {
                List<String> childIds = new ArrayList<>();
                for (int i = 0; i < imageUrls.size(); i++) {
                    String itemId = createContainer(userId, accessToken, Map.of(
                            "media_type", "IMAGE",
                            "image_url", imageUrls.get(i),
                            "is_carousel_item", "true"));
                    waitForContainerReady("item " + (i + 1), itemId, accessToken, false);
                    childIds.add(itemId);
                }

                Map<String, String> parentParams = text.isBlank()
                        ? Map.of("media_type", "CAROUSEL", "children", String.join(",", childIds))
                        : Map.of("media_type", "CAROUSEL", "children", String.join(",", childIds), "text", text);
                containerId = createContainer(userId, accessToken, parentParams);
                persistContainerId(job, containerId);
            } else {
                log.info("Resuming Threads publish for job ID: {} from persisted container ID: {}", job.getId(), containerId);
            }

            finalizePublish(job, userId, accessToken, containerId, credentials, false);
        } catch (RestClientResponseException httpError) {
            warnIfTokenError(httpError, credentials);
            throw httpError;
        }
    }

    private void publishSingleImage(Job job) {
        List<String> imageUrls = validateHttpsImageUrls(job);
        if (imageUrls.size() != 1) {
            throw new IllegalArgumentException(
                    "SINGLE_IMAGE requires exactly 1 HTTPS image URL for Threads (got " + imageUrls.size() + ").");
        }
        publishSingleImageInternal(job, imageUrls.get(0));
    }

    private void publishSingleImageInternal(Job job, String imageUrl) {
        String text = ThreadsTextHelper.resolveTextForPublish(job.getThreadsText(), job.getCaption(), false);
        if (shouldShortCircuitAlreadyPublished(job)) {
            return;
        }

        ThreadsCredentialResolver.ResolvedCredentials credentials =
                credentialResolver.resolveForJob(job, properties.isDryRun());

        if (properties.isDryRun()) {
            log.info("[DRY RUN] Validated Threads IMAGE payload for job ID: {} "
                            + "(account={}, url={}, existingContainerId={}, textLength={}). Skipping threads_publish.",
                    job.getId(),
                    accountLabel(credentials),
                    imageUrl,
                    job.getThreadsContainerId(),
                    text.length());
            return;
        }

        String userId = requireThreadsUserId(job, credentials);
        String accessToken = credentials.accessToken();

        try {
            String containerId = job.getThreadsContainerId();
            if (containerId == null || containerId.isBlank()) {
                Map<String, String> params = text.isBlank()
                        ? Map.of("media_type", "IMAGE", "image_url", imageUrl)
                        : Map.of("media_type", "IMAGE", "image_url", imageUrl, "text", text);
                containerId = createContainer(userId, accessToken, params);
                persistContainerId(job, containerId);
            }
            finalizePublish(job, userId, accessToken, containerId, credentials, false);
        } catch (RestClientResponseException httpError) {
            warnIfTokenError(httpError, credentials);
            throw httpError;
        }
    }

    private void publishVideo(Job job) {
        String videoUrl = requireHttpsUrl(job.getVideoUrl(), "videoUrl");
        String text = ThreadsTextHelper.resolveTextForPublish(job.getThreadsText(), job.getCaption(), false);
        if (shouldShortCircuitAlreadyPublished(job)) {
            return;
        }

        ThreadsCredentialResolver.ResolvedCredentials credentials =
                credentialResolver.resolveForJob(job, properties.isDryRun());

        if (properties.isDryRun()) {
            log.info("[DRY RUN] Validated Threads VIDEO payload for job ID: {} "
                            + "(account={}, videoUrl={}, existingContainerId={}, textLength={}). Skipping threads_publish.",
                    job.getId(),
                    accountLabel(credentials),
                    videoUrl,
                    job.getThreadsContainerId(),
                    text.length());
            return;
        }

        String userId = requireThreadsUserId(job, credentials);
        String accessToken = credentials.accessToken();

        try {
            String containerId = job.getThreadsContainerId();
            if (containerId == null || containerId.isBlank()) {
                Map<String, String> params = text.isBlank()
                        ? Map.of("media_type", "VIDEO", "video_url", videoUrl)
                        : Map.of("media_type", "VIDEO", "video_url", videoUrl, "text", text);
                containerId = createContainer(userId, accessToken, params);
                persistContainerId(job, containerId);
            }
            finalizePublish(job, userId, accessToken, containerId, credentials, true);
        } catch (RestClientResponseException httpError) {
            warnIfTokenError(httpError, credentials);
            throw httpError;
        }
    }

    private void publishText(Job job) {
        String text = ThreadsTextHelper.resolveTextForPublish(job.getThreadsText(), job.getCaption(), true);
        if (shouldShortCircuitAlreadyPublished(job)) {
            return;
        }

        ThreadsCredentialResolver.ResolvedCredentials credentials =
                credentialResolver.resolveForJob(job, properties.isDryRun());

        if (properties.isDryRun()) {
            log.info("[DRY RUN] Validated Threads TEXT payload for job ID: {} "
                            + "(account={}, existingContainerId={}, textLength={}). Skipping threads_publish.",
                    job.getId(),
                    accountLabel(credentials),
                    job.getThreadsContainerId(),
                    text.length());
            return;
        }

        String userId = requireThreadsUserId(job, credentials);
        String accessToken = credentials.accessToken();

        try {
            String containerId = job.getThreadsContainerId();
            if (containerId == null || containerId.isBlank()) {
                containerId = createContainer(userId, accessToken, Map.of(
                        "media_type", "TEXT",
                        "text", text));
                persistContainerId(job, containerId);
            }
            finalizePublish(job, userId, accessToken, containerId, credentials, false);
        } catch (RestClientResponseException httpError) {
            warnIfTokenError(httpError, credentials);
            throw httpError;
        }
    }

    private void finalizePublish(
            Job job,
            String userId,
            String accessToken,
            String containerId,
            ThreadsCredentialResolver.ResolvedCredentials credentials,
            boolean isVideo) {
        String status = waitForContainerReady("threads", containerId, accessToken, isVideo);
        if ("PUBLISHED".equals(status)) {
            log.warn("Threads container {} for job ID {} already reports status=PUBLISHED; skipping duplicate threads_publish.",
                    containerId, job.getId());
            return;
        }
        String mediaId = publishContainer(userId, accessToken, containerId);
        job.setThreadsMediaId(mediaId);
        if (jobRepository != null) {
            jobRepository.save(job);
        }
        log.info("Successfully published to Threads for job ID: {} (account={}). Container ID: {}, Media ID: {}",
                job.getId(), accountLabel(credentials), containerId, mediaId);
    }

    private String createContainer(String userId, String accessToken, Map<String, String> params) {
        String response = restClient.post()
                .uri(uriBuilder -> {
                    var builder = uriBuilder.path("/{userId}/threads")
                            .queryParam("access_token", accessToken);
                    params.forEach(builder::queryParam);
                    return builder.build(userId);
                })
                .retrieve()
                .body(String.class);
        return extractId(response, "container creation");
    }

    private String publishContainer(String userId, String accessToken, String containerId) {
        String response = restClient.post()
                .uri(uriBuilder -> uriBuilder.path("/{userId}/threads_publish")
                        .queryParam("creation_id", containerId)
                        .queryParam("access_token", accessToken)
                        .build(userId))
                .retrieve()
                .body(String.class);
        return extractId(response, "threads_publish");
    }

    private String waitForContainerReady(String label, String containerId, String accessToken, boolean isVideo) {
        int maxAttempts = Math.max(1, isVideo ? properties.getVideoPollMaxAttempts() : properties.getPollMaxAttempts());
        long intervalMs = Math.max(0L, isVideo ? properties.getVideoPollIntervalMs() : properties.getPollIntervalMs());

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            String response = restClient.get()
                    .uri(uriBuilder -> uriBuilder.path("/{containerId}")
                            .queryParam("fields", "status,error_message")
                            .queryParam("access_token", accessToken)
                            .build(containerId))
                    .retrieve()
                    .body(String.class);
            String status = extractStatus(response);
            if ("FINISHED".equals(status) || "PUBLISHED".equals(status)) {
                return status;
            }
            if ("ERROR".equals(status) || "EXPIRED".equals(status)) {
                throw new IllegalStateException(
                        "Threads " + label + " container " + containerId + " entered terminal status '" + status + "'.");
            }
            if (attempt < maxAttempts && intervalMs > 0L) {
                try {
                    Thread.sleep(intervalMs);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("Interrupted while polling Threads container " + containerId, ie);
                }
            }
        }
        throw new IllegalStateException(
                "Timed out waiting for Threads " + label + " container " + containerId + " to reach FINISHED status.");
    }

    private String extractId(String response, String stage) {
        try {
            JsonNode root = objectMapper.readTree(response != null ? response : "{}");
            String id = root.path("id").asText("");
            if (id.isBlank()) {
                throw new IllegalStateException("Threads " + stage + " returned no 'id'.");
            }
            return id;
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Invalid JSON response during Threads " + stage + ": "
                    + SecretRedactor.redact(ex.getMessage()), ex);
        }
    }

    private String extractStatus(String response) {
        try {
            JsonNode root = objectMapper.readTree(response != null ? response : "{}");
            String status = root.path("status").asText("");
            if (status.isBlank()) {
                status = root.path("status_code").asText("");
            }
            return status.trim().toUpperCase(Locale.ROOT);
        } catch (Exception ex) {
            throw new IllegalStateException("Invalid JSON response while polling Threads container: "
                    + SecretRedactor.redact(ex.getMessage()), ex);
        }
    }

    private List<String> validateHttpsImageUrls(Job job) {
        List<String> urls = job.getImageUrls();
        if (urls == null || urls.isEmpty()) {
            throw new IllegalArgumentException("At least 1 public HTTPS image URL is required for Threads publishing.");
        }
        List<String> validated = new ArrayList<>();
        for (String url : urls) {
            validated.add(requireHttpsUrl(url, "imageUrl"));
        }
        return validated;
    }

    private static String requireHttpsUrl(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException(field + " must be a valid public https:// URL.");
        }
        String trimmed = raw.trim();
        final URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(field + " is not a valid URI: " + SecretRedactor.redact(trimmed));
        }
        if (uri.getScheme() == null || !"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isBlank()) {
            throw new IllegalArgumentException(field + " must use https:// with a valid host for Threads publishing.");
        }
        return trimmed;
    }

    private boolean shouldShortCircuitAlreadyPublished(Job job) {
        if (!properties.isDryRun() && job.getThreadsMediaId() != null && !job.getThreadsMediaId().isBlank()) {
            log.info("Job ID {} already has threadsMediaId={}; skipping duplicate Threads publish.",
                    job.getId(), job.getThreadsMediaId());
            return true;
        }
        return false;
    }

    private void persistContainerId(Job job, String containerId) {
        job.setThreadsContainerId(containerId);
        if (jobRepository != null) {
            jobRepository.save(job);
        }
    }

    private static String requireThreadsUserId(Job job, ThreadsCredentialResolver.ResolvedCredentials credentials) {
        if (credentials.threadsUserId() == null || credentials.threadsUserId().isBlank()) {
            throw new IllegalStateException("Threads user ID is not configured for job " + job.getId());
        }
        return credentials.threadsUserId().trim();
    }

    private static String accountLabel(ThreadsCredentialResolver.ResolvedCredentials credentials) {
        return credentials.isGlobalFallback() ? "legacy-global" : credentials.handleOrLabel();
    }

    private void warnIfTokenError(RestClientResponseException error, ThreadsCredentialResolver.ResolvedCredentials credentials) {
        int code = error.getStatusCode().value();
        String body = error.getResponseBodyAsString();
        boolean isOAuth = body != null && (body.contains("OAuthException") || body.contains("\"code\":190"));
        if (code == HttpStatus.UNAUTHORIZED.value() || code == HttpStatus.FORBIDDEN.value() || isOAuth) {
            log.warn("Threads authentication error (HTTP {}) for account {}. Rotate token via PATCH /api/v1/threads-accounts or THREADS_ACCESS_TOKEN. Details: {}",
                    code,
                    accountLabel(credentials),
                    SecretRedactor.redact(body));
        }
    }
}
