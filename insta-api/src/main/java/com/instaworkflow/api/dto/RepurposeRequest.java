package com.instaworkflow.api.dto;

import java.util.UUID;

public record RepurposeRequest(
        String targetFormat,
        String aspectRatio,
        Integer slideIndex,
        UUID instagramAccountId,
        String brandKitId,
        String scheduledAt,
        String audioTrackId,
        Double targetDurationSeconds,
        Boolean includeOutro) {
}
