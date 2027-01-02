package com.instaworkflow.api.dto.threadsautoqueue;

import java.util.List;
import java.util.UUID;

public record CreateThreadsTopicsRequest(
        UUID threadsAccountId,
        List<TopicInput> topics) {

    public record TopicInput(
            String topic,
            String pillar,
            String tone,
            String postStyle,
            String source) {
    }
}
