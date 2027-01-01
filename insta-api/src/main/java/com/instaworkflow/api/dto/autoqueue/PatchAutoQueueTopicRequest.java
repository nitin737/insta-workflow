package com.instaworkflow.api.dto.autoqueue;

public record PatchAutoQueueTopicRequest(
        String topic,
        String pillar,
        String tone,
        String deckFormat,
        Integer slideCount,
        String status,
        Integer sortOrder) {
}
