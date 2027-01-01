package com.instaworkflow.api.dto.autoqueue;

import java.util.UUID;

public record InventTopicsRequest(
        String deckFormat,
        String pillar,
        String tone,
        Integer count,
        Integer slideCount,
        UUID instagramAccountId,
        Boolean persist) {
}
