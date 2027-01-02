package com.instaworkflow.api.dto.threadsautoqueue;

import java.util.List;

public record UpsertThreadsScheduleRequest(
        String brandKitId,
        Boolean enabled,
        String timezone,
        List<String> slotTimes,
        String generateAtTime,
        List<String> styleRotation,
        Integer rotationCursor) {
}
