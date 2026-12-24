package com.instaworkflow.resumeapi.service;

import com.instaworkflow.resumeapi.model.AsyncGenerateRequest;
import com.instaworkflow.resumeapi.model.GenerationJob;
import com.instaworkflow.resumeapi.model.GenerationJobStatus;
import com.instaworkflow.resumeapi.repository.GenerationJobRepository;
import com.instaworkflow.resumeapi.security.WebhookSecurityUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.client.WebClient;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@Service
public class AsyncGenerationService {

    private static final Logger log = LoggerFactory.getLogger(AsyncGenerationService.class);
    private static final String SIGNATURE_HEADER = "X-Webhook-Signature";

    private final ResumeService resumeService;
    private final GenerationJobRepository generationJobRepository;
    private final WebClient webClient;

    @Value("${resume.webhook.secret:}")
    private String webhookSecret;

    @Value("${resume.webhook.max-retries:3}")
    private int maxRetries = 3;

    @Value("${resume.webhook.allow-private-addresses:false}")
    private boolean allowPrivateAddresses = false;

    public AsyncGenerationService(ResumeService resumeService,
                                  GenerationJobRepository generationJobRepository) {
        this.resumeService = resumeService;
        this.generationJobRepository = generationJobRepository;
        this.webClient = WebClient.builder().build();
    }

    public GenerationJob createJob(Long tenantId, AsyncGenerateRequest request) {
        WebhookSecurityUtils.validateWebhookUrl(request.webhookUrl(), allowPrivateAddresses);

        GenerationJob job = new GenerationJob();
        job.setTenantId(tenantId);
        job.setTemplateId(request.templateId());
        job.setEngine(request.engine());
        job.setStatus(GenerationJobStatus.PENDING);
        job.setWebhookUrl(request.webhookUrl());
        return generationJobRepository.save(job);
    }

    @Async("pdfGenerationExecutor")
    public void processJob(UUID jobId, AsyncGenerateRequest request) {
        long startNanos = System.nanoTime();
        GenerationJob job = generationJobRepository.findById(jobId).orElse(null);
        if (job == null) {
            log.warn("Generation job {} not found for async processing", jobId);
            return;
        }

        job.setStatus(GenerationJobStatus.PROCESSING);
        generationJobRepository.save(job);

        try {
            byte[] pdfBytes = resumeService.generatePdfSync(
                    request.templateId(),
                    request.data(),
                    request.engine(),
                    request.theme()
            );
            long durationMs = (System.nanoTime() - startNanos) / 1_000_000L;
            job.setStatus(GenerationJobStatus.COMPLETED);
            job.setDurationMs(durationMs);
            job.setCompletedAt(LocalDateTime.now());
            generationJobRepository.save(job);

            deliverWebhookWithRetry(job, pdfBytes, "success", null);
        } catch (Exception ex) {
            long durationMs = (System.nanoTime() - startNanos) / 1_000_000L;
            log.error("Async generation job {} failed", jobId, ex);
            job.setStatus(GenerationJobStatus.FAILED);
            job.setErrorMessage(truncate(ex.getMessage(), 1900));
            job.setDurationMs(durationMs);
            job.setCompletedAt(LocalDateTime.now());
            generationJobRepository.save(job);

            deliverWebhookWithRetry(job, null, "failed", ex.getMessage());
        }
    }

    private void deliverWebhookWithRetry(GenerationJob job, byte[] pdfBytes, String status, String errorMsg) {
        int attempts = Math.max(1, maxRetries);
        for (int attempt = 1; attempt <= attempts; attempt++) {
            job.setWebhookAttempts(attempt);
            try {
                if (pdfBytes != null) {
                    sendMultipartWebhook(job.getId(), job.getWebhookUrl(), pdfBytes, status);
                } else {
                    sendJsonWebhook(job.getId(), job.getWebhookUrl(), status, errorMsg);
                }
                job.setWebhookDelivered(true);
                generationJobRepository.save(job);
                return;
            } catch (Exception e) {
                log.warn("Webhook attempt {}/{} failed for job {}: {}", attempt, attempts, job.getId(), e.getMessage());
                generationJobRepository.save(job);
                if (attempt < attempts) {
                    try {
                        Thread.sleep((long) Math.pow(2, attempt - 1) * 500L);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        return;
                    }
                }
            }
        }
    }

    private void sendMultipartWebhook(UUID jobId, String webhookUrl, byte[] pdfBytes, String status) {
        ByteArrayResource resource = new ByteArrayResource(pdfBytes) {
            @Override
            public String getFilename() {
                return "resume.pdf";
            }
        };

        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("jobId", jobId.toString());
        body.add("file", resource);
        body.add("status", status);

        String signature = WebhookSecurityUtils.signPayload(pdfBytes, webhookSecret);
        WebClient.RequestBodySpec spec = webClient.post()
                .uri(webhookUrl)
                .contentType(MediaType.MULTIPART_FORM_DATA);
        if (signature != null) {
            spec = spec.header(SIGNATURE_HEADER, signature);
        }
        spec.bodyValue(body)
                .retrieve()
                .toBodilessEntity()
                .block(Duration.ofSeconds(10));
    }

    private void sendJsonWebhook(UUID jobId, String webhookUrl, String status, String errorMsg) {
        Map<String, Object> payload = Map.of(
                "jobId", jobId.toString(),
                "status", status,
                "error", errorMsg != null ? errorMsg : "Unknown error"
        );
        byte[] signBytes = (jobId + "|" + status + "|" + (errorMsg != null ? errorMsg : "")).getBytes(StandardCharsets.UTF_8);
        String signature = WebhookSecurityUtils.signPayload(signBytes, webhookSecret);

        WebClient.RequestBodySpec spec = webClient.post()
                .uri(webhookUrl)
                .contentType(MediaType.APPLICATION_JSON);
        if (signature != null) {
            spec = spec.header(SIGNATURE_HEADER, signature);
        }
        spec.bodyValue(payload)
                .retrieve()
                .toBodilessEntity()
                .block(Duration.ofSeconds(10));
    }

    private String truncate(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
