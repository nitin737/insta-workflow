package com.instaworkflow.api.dto.threadsautoqueue;

import java.time.Instant;
import java.util.UUID;

public record ThreadsAutoQueueTopicResponse(
        UUID id,
        Long tenantId,
        UUID threadsAccountId,
        String topic,
        String pillar,
        String tone,
        String postStyle,
        String status,
        UUID usedJobId,
        int sortOrder,
        String source,
        Instant createdAt,
        Instant updatedAt) {
}
