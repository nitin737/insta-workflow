package com.instaworkflow.api.dto.autoqueue;

import com.instaworkflow.api.controller.GenerationController;

import java.time.Instant;
import java.util.UUID;

public record AutoQueueSlotResponse(
        UUID id,
        UUID scheduleId,
        UUID instagramAccountId,
        String accountHandle,
        Instant scheduledAt,
        String slotLabel,
        String slotState,
        String sourceKind,
        String deckFormat,
        String pillar,
        String tone,
        Integer slideCount,
        Integer rotationIndex,
        String errorCode,
        String errorMessage,
        boolean overdue,
        UUID jobId,
        GenerationController.CarouselResponse job,
        Instant createdAt,
        Instant updatedAt) {
}
