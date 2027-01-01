package com.instaworkflow.api.dto.autoqueue;

import java.time.Instant;
import java.util.UUID;

public record AutoQueueTopicResponse(
        UUID id,
        Long tenantId,
        UUID instagramAccountId,
        String topic,
        String pillar,
        String tone,
        String deckFormat,
        Integer slideCount,
        String status,
        UUID usedJobId,
        int sortOrder,
        String source,
        Instant createdAt,
        Instant updatedAt) {
}
