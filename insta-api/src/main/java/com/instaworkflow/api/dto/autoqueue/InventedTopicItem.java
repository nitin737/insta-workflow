package com.instaworkflow.api.dto.autoqueue;

import java.util.UUID;

public record InventedTopicItem(
        String topic,
        String pillar,
        String tone,
        String deckFormat,
        Integer slideCount,
        UUID savedTopicId) {
}
