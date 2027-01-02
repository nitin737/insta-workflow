package com.instaworkflow.api.dto.autoqueue;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AutoQueueScheduleResponse(
        UUID id,
        Long tenantId,
        UUID instagramAccountId,
        String accountHandle,
        String brandKitId,
        boolean enabled,
        String timezone,
        List<String> slotTimes,
        String generateAtTime,
        List<RotationEntry> rotation,
        int rotationCursor,
        Instant nextGenerateAt,
        List<Instant> nextSlotTimes,
        boolean autoCrossPostToThreads,
        UUID threadsAccountId,
        Instant createdAt,
        Instant updatedAt) {
}
