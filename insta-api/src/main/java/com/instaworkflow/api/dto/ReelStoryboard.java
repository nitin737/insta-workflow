package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReelStoryboard(
        String topic,
        String caption,
        List<String> hashtags,
        List<ReelScene> scenes,
        boolean includeOutro,
        String audioTrackId,
        double totalDurationSeconds) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ReelScene(
            String headline,
            String body,
            String code,
            String language,
            List<String> bullets,
            double durationSeconds,
            SlideBlock slideBlock) {
    }
}
