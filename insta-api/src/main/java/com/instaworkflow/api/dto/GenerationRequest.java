package com.instaworkflow.api.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

import java.util.UUID;

@Builder
public record GenerationRequest(
        @NotBlank String topic,
        @NotBlank String pillar,
        @NotBlank String tone,
        String targetDate,
        String templateName,
        String deckFormat,
        Integer slideCount,
        String brandKitId,
        UUID instagramAccountId,
        String mediaFormat,
        String aspectRatio,
        String audioTrackId,
        Double targetDurationSeconds) {
}
