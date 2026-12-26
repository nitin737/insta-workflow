package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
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
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class InstagramPublisherService {

    private static final Logger log = LoggerFactory.getLogger(InstagramPublisherService.class);
    private final InstagramProperties properties;
    private final RestClient restClient;
    private final JobRepository jobRepository;
    private final InstagramCredentialResolver credentialResolver;

    @Autowired
    public InstagramPublisherService(
            InstagramProperties properties,
            JobRepository jobRepository,
            InstagramCredentialResolver credentialResolver) {
        this(properties, buildRestClient(properties), jobRepository, credentialResolver);
    }

    public InstagramPublisherService(InstagramProperties properties) {
        this(properties, buildRestClient(properties), null, new InstagramCredentialResolver(null, null, null, properties));
    }

    InstagramPublisherService(InstagramProperties properties, RestClient restClient, JobRepository jobRepository) {
        this(properties, restClient, jobRepository, new InstagramCredentialResolver(null, null, null, properties));
    }

    InstagramPublisherService(
            InstagramProperties properties,
            RestClient restClient,
            JobRepository jobRepository,
            InstagramCredentialResolver credentialResolver) {
        this.properties = properties;
        this.restClient = restClient;
        this.jobRepository = jobRepository;
        this.credentialResolver = credentialResolver != null
                ? credentialResolver
                : new InstagramCredentialResolver(null, null, null, properties);
    }

    private static RestClient buildRestClient(InstagramProperties properties) {
        String baseUrl = properties.getApiUrl() != null && !properties.getApiUrl().isBlank()
                ? properties.getApiUrl().trim()
                : InstagramProperties.DEFAULT_API_URL;
        return RestClient.builder().baseUrl(baseUrl).build();
    }

    public boolean isDryRun() {
        return properties.isDryRun();
    }

    /**
     * Publishes a carousel job to Instagram using strictly resolved per-account credentials
     * (or global InstagramProperties solely for unlinked legacy jobs).
     * Validates HTTPS URLs pre-flight, polls child and parent containers strictly,
     * persists instagramContainerId before polling/publishing for idempotent retries,
     * and skips media_publish when instagram.dry-run is true.
     */
    @Retry(name = "instagram")
    public void publishCarousel(Job job) {
        log.info("Starting publish process for job ID: {} (dryRun={})", job.getId(), properties.isDryRun());

        // Pre-flight validation before any Meta call
        List<String> imageUrls = validateHttpsImageUrls(job);
        String caption = buildFullCaption(job);

        if (!properties.isDryRun()
                && job.getInstagramMediaId() != null
                && !job.getInstagramMediaId().isBlank()) {
            log.info("Job ID: {} already has persisted instagramMediaId={}; skipping duplicate media_publish.",
                    job.getId(), job.getInstagramMediaId());
            return;
        }

        InstagramCredentialResolver.ResolvedCredentials credentials =
                credentialResolver.resolveForJob(job, properties.isDryRun());

        if (properties.isDryRun()) {
            log.info("[DRY RUN] Validated Instagram carousel payload for job ID: {} "
                            + "(account={}, slides={}, existingContainerId={}, captionLength={}). Skipping Meta media_publish.",
                    job.getId(),
                    credentials.isGlobalFallback() ? "legacy-global" : credentials.handleOrLabel(),
                    imageUrls.size(),
                    job.getInstagramContainerId(),
                    caption.length());
            return;
        }

        String accountId = credentials.igUserId();
        String accessToken = credentials.accessToken();

        if (accountId == null || accountId.isBlank() || accessToken == null || accessToken.isBlank()) {
            log.warn("Instagram credentials not configured for job ID: {} (account={}).",
                    job.getId(), credentials.isGlobalFallback() ? "legacy-global" : credentials.handleOrLabel());
            if (credentials.isGlobalFallback()) {
                throw new IllegalStateException("Instagram credentials are not configured");
            }
            throw new AccountCredentialException(
                    "Instagram credentials are not configured for account " + credentials.handleOrLabel() + ".");
        }

        try {
            String carouselId = job.getInstagramContainerId();
            if (carouselId == null || carouselId.isBlank()) {
                // 1. Create and poll item containers for each slide
                List<String> containerIds = new ArrayList<>();
                for (int i = 0; i < imageUrls.size(); i++) {
                    String itemId = createItemContainer(accountId, accessToken, imageUrls.get(i));
                    waitForContainerReady("item " + (i + 1), itemId, accessToken);
                    containerIds.add(itemId);
                }

                // 2. Create parent carousel container and persist ID immediately for idempotent retries
                carouselId = createCarouselContainer(accountId, accessToken, containerIds, caption);
                job.setInstagramContainerId(carouselId);
                if (jobRepository != null) {
                    jobRepository.save(job);
                }
            } else {
                log.info("Resuming publish for job ID: {} from persisted container ID: {}", job.getId(), carouselId);
            }

            // 3. Poll parent carousel container readiness before publishing
            waitForContainerReady("carousel", carouselId, accessToken);

            // 4. Publish the carousel
            String mediaId = publishContainer(accountId, accessToken, carouselId);
            job.setInstagramMediaId(mediaId);
            if (jobRepository != null) {
                jobRepository.save(job);
            }

            log.info("Successfully published carousel for job ID: {} (account={}). Carousel ID: {}, Media ID: {}",
                    job.getId(),
                    credentials.isGlobalFallback() ? "legacy-global" : credentials.handleOrLabel(),
                    carouselId,
                    mediaId);
        } catch (RestClientResponseException httpError) {
            warnIfTokenError(httpError, credentials);
            throw httpError;
        }
    }

    List<String> validateHttpsImageUrls(Job job) {
        List<String> urls = job.getImageUrls();
        if (urls == null || urls.isEmpty()) {
            throw new IllegalArgumentException("No image URLs found for job " + job.getId());
        }
        List<String> validated = new ArrayList<>(urls.size());
        for (int i = 0; i < urls.size(); i++) {
            String raw = urls.get(i);
            if (raw == null || raw.isBlank()) {
                throw new IllegalArgumentException(
                        "Image URL at index " + i + " for job " + job.getId() + " is blank; public HTTPS URL is required");
            }
            String trimmed = raw.trim();
            URI uri;
            try {
                uri = URI.create(trimmed);
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException(
                        "Invalid image URL '" + trimmed + "' at index " + i + " for job " + job.getId()
                                + "; public HTTPS URL is required", ex);
            }
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isBlank()) {
                throw new IllegalArgumentException(
                        "Non-HTTPS image URL '" + trimmed + "' at index " + i + " for job " + job.getId()
                                + "; enable USE_CLOUDINARY=true to supply public HTTPS URLs");
            }
            validated.add(trimmed);
        }
        return validated;
    }

    String buildFullCaption(Job job) {
        String base = (job.getCaption() != null && !job.getCaption().isBlank())
                ? job.getCaption().trim()
                : (job.getTopic() != null ? job.getTopic() : "Generated automatically by InstaWorkflow");

        if (job.getHashtags() == null || job.getHashtags().isBlank()) {
            return base;
        }
        String tags = Arrays.stream(job.getHashtags().split(","))
                .map(String::trim)
                .filter(t -> !t.isEmpty())
                .map(t -> t.startsWith("#") ? t : "#" + t)
                .collect(Collectors.joining(" "));

        return tags.isEmpty() ? base : base + "\n\n" + tags;
    }

    private void waitForContainerReady(String kind, String containerId, String accessToken) {
        int maxAttempts = Math.max(1, properties.getPollMaxAttempts());
        long intervalMs = Math.max(0L, properties.getPollIntervalMs());
        String lastStatus = "UNKNOWN";

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            @SuppressWarnings("unchecked")
            Map<String, Object> status = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/{containerId}")
                            .queryParam("fields", "status_code")
                            .queryParam("access_token", "{accessToken}")
                            .build(Map.of(
                                    "containerId", containerId,
                                    "accessToken", accessToken)))
                    .retrieve()
                    .body(Map.class);

            Object rawCode = status != null ? status.get("status_code") : null;
            if (rawCode == null || rawCode.toString().isBlank()) {
                lastStatus = "MISSING";
            } else {
                String code = rawCode.toString().trim().toUpperCase(Locale.ROOT);
                lastStatus = code;
                if ("FINISHED".equals(code) || "PUBLISHED".equals(code)) {
                    return;
                }
                if ("ERROR".equals(code) || "EXPIRED".equals(code)) {
                    throw new IllegalStateException(
                            "Instagram " + kind + " container " + containerId + " failed with status_code=" + code);
                }
            }

            if (attempt < maxAttempts && intervalMs > 0L) {
                try {
                    Thread.sleep(intervalMs);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(
                            "Interrupted while polling Instagram " + kind + " container " + containerId, ie);
                }
            }
        }

        throw new IllegalStateException(
                "Timed out waiting for Instagram " + kind + " container " + containerId
                        + " after " + maxAttempts + " attempts (last status_code=" + lastStatus + ")");
    }

    private String createItemContainer(String accountId, String accessToken, String imageUrl) {
        log.debug("Creating item container for URL: {}", imageUrl);
        var response = restClient.post()
                .uri(uriBuilder -> uriBuilder
                        .path("/{accountId}/media")
                        .queryParam("image_url", "{imageUrl}")
                        .queryParam("is_carousel_item", "true")
                        .queryParam("access_token", "{accessToken}")
                        .build(Map.of(
                                "accountId", accountId,
                                "imageUrl", imageUrl,
                                "accessToken", accessToken)))
                .retrieve()
                .body(Map.class);

        if (response != null && response.containsKey("id")) {
            return response.get("id").toString();
        }
        throw new IllegalStateException("Failed to create item container: " + SecretRedactor.redact(String.valueOf(response)));
    }

    private String createCarouselContainer(String accountId, String accessToken, List<String> childrenIds, String caption) {
        log.debug("Creating carousel container with {} children", childrenIds.size());
        String childrenStr = String.join(",", childrenIds);

        var response = restClient.post()
                .uri(uriBuilder -> uriBuilder
                        .path("/{accountId}/media")
                        .queryParam("media_type", "CAROUSEL")
                        .queryParam("children", "{children}")
                        .queryParam("caption", "{caption}")
                        .queryParam("access_token", "{accessToken}")
                        .build(Map.of(
                                "accountId", accountId,
                                "children", childrenStr,
                                "caption", caption,
                                "accessToken", accessToken)))
                .retrieve()
                .body(Map.class);

        if (response != null && response.containsKey("id")) {
            return response.get("id").toString();
        }
        throw new IllegalStateException("Failed to create carousel container: " + SecretRedactor.redact(String.valueOf(response)));
    }

    private String publishContainer(String accountId, String accessToken, String creationId) {
        log.debug("Publishing container ID: {}", creationId);
        var response = restClient.post()
                .uri(uriBuilder -> uriBuilder
                        .path("/{accountId}/media_publish")
                        .queryParam("creation_id", "{creationId}")
                        .queryParam("access_token", "{accessToken}")
                        .build(Map.of(
                                "accountId", accountId,
                                "creationId", creationId,
                                "accessToken", accessToken)))
                .retrieve()
                .body(Map.class);

        if (response == null || !response.containsKey("id")) {
            throw new IllegalStateException("Failed to publish container: " + SecretRedactor.redact(String.valueOf(response)));
        }
        return response.get("id").toString();
    }

    private void warnIfTokenError(
            RestClientResponseException ex,
            InstagramCredentialResolver.ResolvedCredentials credentials) {
        String safeBody = SecretRedactor.redact(ex.getResponseBodyAsString());
        String safeMessage = SecretRedactor.redact(ex.getMessage());
        String combined = (safeBody == null ? "" : safeBody) + " " + (safeMessage == null ? "" : safeMessage);
        String lower = combined.toLowerCase(Locale.ROOT);
        boolean authStatus = ex.getStatusCode().value() == HttpStatus.UNAUTHORIZED.value()
                || ex.getStatusCode().value() == HttpStatus.FORBIDDEN.value();
        boolean oauthPayload = lower.contains("oauthexception")
                || lower.contains("access token")
                || lower.contains("session has expired")
                || lower.contains("\"code\":190")
                || lower.contains("\"code\": 190")
                || lower.contains("error validating access token");
        if (authStatus || oauthPayload) {
            if (credentials.isGlobalFallback()) {
                log.warn("Instagram access token appears expired or invalid (status={}). "
                        + "Refresh INSTAGRAM_ACCESS_TOKEN in .env and re-verify in Meta Developer Portal. Details: {}",
                        ex.getStatusCode().value(), safeBody);
            } else {
                log.warn("Instagram access token for account {} appears expired or invalid (status={}). "
                        + "Rotate the token in Studio or via PATCH /api/v1/instagram-accounts. Details: {}",
                        credentials.handleOrLabel(), ex.getStatusCode().value(), safeBody);
            }
        }
    }
}
