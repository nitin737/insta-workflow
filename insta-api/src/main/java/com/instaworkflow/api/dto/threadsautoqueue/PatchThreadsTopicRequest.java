package com.instaworkflow.api.dto.threadsautoqueue;

public record PatchThreadsTopicRequest(
        String topic,
        String pillar,
        String tone,
        String postStyle,
        String status,
        Integer sortOrder) {
}
