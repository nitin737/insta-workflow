package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReelSpecSnapshot(
        String source,
        ReelStoryboard storyboard,
        VideoProbe probe,
        Long renderDurationMs,
        String audioTrackUsed) {
}
