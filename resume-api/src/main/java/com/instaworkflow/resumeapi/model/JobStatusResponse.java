package com.instaworkflow.resumeapi.model;

import java.time.LocalDateTime;
import java.util.UUID;

public record JobStatusResponse(
    UUID jobId,
    String templateId,
    EngineType engine,
    GenerationJobStatus status,
    boolean webhookDelivered,
    int webhookAttempts,
    String errorMessage,
    Long durationMs,
    LocalDateTime createdAt,
    LocalDateTime completedAt
) {
    public static JobStatusResponse from(GenerationJob job) {
        return new JobStatusResponse(
                job.getId(),
                job.getTemplateId(),
                job.getEngine(),
                job.getStatus(),
                job.isWebhookDelivered(),
                job.getWebhookAttempts(),
                job.getErrorMessage(),
                job.getDurationMs(),
                job.getCreatedAt(),
                job.getCompletedAt()
        );
    }
}
