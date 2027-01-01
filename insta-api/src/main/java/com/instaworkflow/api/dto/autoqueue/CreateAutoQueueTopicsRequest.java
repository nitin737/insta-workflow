package com.instaworkflow.api.dto.autoqueue;

import java.util.List;
import java.util.UUID;

public record CreateAutoQueueTopicsRequest(
        List<TopicItemInput> items,
        UUID instagramAccountId,
        String pillar,
        String tone,
        String deckFormat,
        Integer slideCount,
        String source) {

    public record TopicItemInput(
            String topic,
            String pillar,
            String tone,
            String deckFormat,
            Integer slideCount,
            UUID instagramAccountId,
            String source) {
    }
}
