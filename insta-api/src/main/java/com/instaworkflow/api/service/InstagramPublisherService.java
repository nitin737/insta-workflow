package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.Job;
import io.github.resilience4j.retry.annotation.Retry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class InstagramPublisherService {

    private static final Logger log = LoggerFactory.getLogger(InstagramPublisherService.class);
    private final InstagramProperties properties;
    private final RestClient restClient;

    public InstagramPublisherService(InstagramProperties properties) {
        this.properties = properties;
        org.springframework.http.client.SimpleClientHttpRequestFactory requestFactory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(java.time.Duration.ofSeconds(5));
        requestFactory.setReadTimeout(java.time.Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(properties.getApiUrl() != null ? properties.getApiUrl() : "https://graph.facebook.com/v19.0")
                .requestFactory(requestFactory)
                .build();
    }

    /**
     * Publishes a carousel job to Instagram.
     * Uses Resilience4j @Retry for rate limits and polls container readiness before publishing.
     */
    @Retry(name = "instagram")
    public void publishCarousel(Job job) {
        log.info("Starting publish process for job ID: {}", job.getId());

        if (job.getImageUrls() == null || job.getImageUrls().isEmpty()) {
            throw new IllegalArgumentException("No image URLs found for job " + job.getId());
        }
        for (String url : job.getImageUrls()) {
            if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                throw new IllegalArgumentException("Instagram requires public HTTP(S) image URLs; got local or invalid URL for job " + job.getId());
            }
        }

        String accountId = properties.getAccount().getId();
        String accessToken = properties.getAccess().getToken();

        if (accountId == null || accountId.isBlank() || accessToken == null || accessToken.isBlank()) {
            log.warn("Instagram credentials not configured. Skipping publish for job ID: {}", job.getId());
            throw new IllegalStateException("Instagram credentials are not configured");
        }

        // 1. Create item containers for each image
        List<String> containerIds = new ArrayList<>();
        for (String url : job.getImageUrls()) {
            String containerId = createItemContainer(accountId, accessToken, url);
            containerIds.add(containerId);
        }

        // 2. Create carousel container with AI-generated caption + hashtags
        String caption = buildFullCaption(job);
        String carouselId = createCarouselContainer(accountId, accessToken, containerIds, caption);
        job.setInstagramContainerId(carouselId);

        // 3. Poll container readiness before publishing
        waitForContainerReady(carouselId, accessToken);

        // 4. Publish the carousel
        String mediaId = publishContainer(accountId, accessToken, carouselId);
        job.setInstagramMediaId(mediaId);

        log.info("Successfully published carousel for job ID: {}. Carousel ID: {}, Media ID: {}",
                job.getId(), carouselId, mediaId);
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

    private void waitForContainerReady(String containerId, String accessToken) {
        for (int attempt = 1; attempt <= 5; attempt++) {
            try {
                @SuppressWarnings("unchecked")
                Map<String, Object> status = restClient.get()
                        .uri(uriBuilder -> uriBuilder
                                .path("/{containerId}")
                                .queryParam("fields", "status_code")
                                .build(containerId))
                        .header("Authorization", "Bearer " + accessToken)
                        .retrieve()
                        .body(Map.class);

                String code = status != null && status.get("status_code") != null
                        ? status.get("status_code").toString()
                        : null;

                if ("FINISHED".equalsIgnoreCase(code) || "PUBLISHED".equalsIgnoreCase(code)) {
                    return;
                }
                if ("ERROR".equalsIgnoreCase(code) || "EXPIRED".equalsIgnoreCase(code)) {
                    throw new RuntimeException("Instagram container failed with status_code=" + code);
                }
                Thread.sleep(1500L);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Interrupted while waiting for Instagram container readiness", ie);
            } catch (RuntimeException re) {
                throw re;
            } catch (Exception e) {
                log.debug("Container status check attempt {} skipped: {}", attempt, e.getMessage());
            }
        }
        throw new IllegalStateException("Instagram container did not reach FINISHED status in time");
    }

    private String createItemContainer(String accountId, String accessToken, String imageUrl) {
        log.debug("Creating item container for URL: {}", imageUrl);
        var form = new org.springframework.util.LinkedMultiValueMap<String, String>();
        form.add("image_url", imageUrl);
        form.add("is_carousel_item", "true");

        var response = restClient.post()
                .uri("/{accountId}/media", accountId)
                .header("Authorization", "Bearer " + accessToken)
                .contentType(org.springframework.http.MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);

        if (response != null && response.containsKey("id")) {
            return response.get("id").toString();
        }
        throw new RuntimeException("Failed to create item container: " + response);
    }

    private String createCarouselContainer(String accountId, String accessToken, List<String> childrenIds, String caption) {
        log.debug("Creating carousel container with {} children", childrenIds.size());
        String childrenStr = String.join(",", childrenIds);
        var form = new org.springframework.util.LinkedMultiValueMap<String, String>();
        form.add("media_type", "CAROUSEL");
        form.add("children", childrenStr);
        form.add("caption", caption);

        var response = restClient.post()
                .uri("/{accountId}/media", accountId)
                .header("Authorization", "Bearer " + accessToken)
                .contentType(org.springframework.http.MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);

        if (response != null && response.containsKey("id")) {
            return response.get("id").toString();
        }
        throw new RuntimeException("Failed to create carousel container: " + response);
    }

    private String publishContainer(String accountId, String accessToken, String creationId) {
        log.debug("Publishing container ID: {}", creationId);
        var form = new org.springframework.util.LinkedMultiValueMap<String, String>();
        form.add("creation_id", creationId);

        var response = restClient.post()
                .uri("/{accountId}/media_publish", accountId)
                .header("Authorization", "Bearer " + accessToken)
                .contentType(org.springframework.http.MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);

        if (response == null || !response.containsKey("id")) {
            throw new RuntimeException("Failed to publish container: " + response);
        }
        return response.get("id").toString();
    }
}
