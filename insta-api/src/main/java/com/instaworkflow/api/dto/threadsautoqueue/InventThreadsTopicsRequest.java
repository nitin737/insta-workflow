package com.instaworkflow.api.dto.threadsautoqueue;

import java.util.UUID;

public record InventThreadsTopicsRequest(
        String postStyle,
        String pillar,
        String tone,
        Integer count,
        Boolean persist,
        UUID threadsAccountId) {
}
