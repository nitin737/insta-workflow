package com.instaworkflow.api.dto.threadsautoqueue;

import com.instaworkflow.api.controller.GenerationController;

import java.time.Instant;
import java.util.UUID;

public record ThreadsAutoQueueSlotResponse(
        UUID id,
        UUID scheduleId,
        UUID threadsAccountId,
        String accountHandle,
        Instant scheduledAt,
        String slotLabel,
        String slotState,
        String sourceKind,
        String postStyle,
        String pillar,
        String tone,
        Integer rotationIndex,
        String errorCode,
        String errorMessage,
        boolean overdue,
        UUID jobId,
        GenerationController.CarouselResponse job,
        Instant createdAt,
        Instant updatedAt) {
}
