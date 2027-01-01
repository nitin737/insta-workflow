package com.instaworkflow.api.dto.autoqueue;

import java.util.List;

public record UpsertAutoQueueScheduleRequest(
        String brandKitId,
        Boolean enabled,
        String timezone,
        List<String> slotTimes,
        String generateAtTime,
        List<RotationEntry> rotation,
        Integer rotationCursor) {
}
