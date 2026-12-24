package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.Job;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private final String webhookUrl;
    private final RestClient restClient;

    public NotificationService(@Value("${app.notifications.webhook-url:}") String webhookUrl) {
        this.webhookUrl = webhookUrl != null ? webhookUrl.trim() : "";
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(4000);
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    public void notifyJobReady(Job job) {
        if (webhookUrl.isEmpty()) {
            return;
        }
        try {
            String text = """
                    Carousel Ready for Review: *%s* (`%s`)
                    Job ID: `%s` | QA Score: %s
                    Slides: %d | Approve via: `POST /api/v1/carousels/%s/approve`
                    """.formatted(
                    job.getTopic(),
                    job.getPillar() != null ? job.getPillar() : "default",
                    job.getId(),
                    job.getQaScore() != null ? job.getQaScore() + "/100" : "N/A",
                    job.getImageUrls() != null ? job.getImageUrls().size() : 0,
                    job.getId());

            restClient.post()
                    .uri(webhookUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "text", text,
                            "content", text,
                            "jobId", job.getId().toString(),
                            "status", job.getStatus().name(),
                            "imageUrls", job.getImageUrls() != null ? job.getImageUrls() : java.util.List.of()))
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            log.warn("Failed to send webhook notification for job {}: {}", job.getId(), e.getMessage());
        }
    }
}
