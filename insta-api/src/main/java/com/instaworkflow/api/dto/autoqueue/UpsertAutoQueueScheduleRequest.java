package com.instaworkflow.api.dto.autoqueue;

import java.util.List;
import java.util.UUID;

public record UpsertAutoQueueScheduleRequest(
        String brandKitId,
        Boolean enabled,
        String timezone,
        List<String> slotTimes,
        String generateAtTime,
        List<RotationEntry> rotation,
        Integer rotationCursor,
        Boolean autoCrossPostToThreads,
        UUID threadsAccountId) {

    public UpsertAutoQueueScheduleRequest(
            String brandKitId,
            Boolean enabled,
            String timezone,
            List<String> slotTimes,
            String generateAtTime,
            List<RotationEntry> rotation,
            Integer rotationCursor) {
        this(brandKitId, enabled, timezone, slotTimes, generateAtTime, rotation, rotationCursor, null, null);
    }
}
