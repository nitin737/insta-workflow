package com.instaworkflow.api.dto.threadsautoqueue;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ThreadsAutoQueueScheduleResponse(
        UUID id,
        Long tenantId,
        UUID threadsAccountId,
        String accountHandle,
        String brandKitId,
        boolean enabled,
        String timezone,
        List<String> slotTimes,
        String generateAtTime,
        List<String> styleRotation,
        int rotationCursor,
        Instant nextGenerateAt,
        List<Instant> nextSlotTimes,
        Instant createdAt,
        Instant updatedAt) {
}
