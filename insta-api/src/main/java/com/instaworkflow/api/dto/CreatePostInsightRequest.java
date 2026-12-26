package com.instaworkflow.api.dto;

import java.util.UUID;

public record CreatePostInsightRequest(
        UUID jobId,
        UUID instagramAccountId,
        String instagramMediaId,
        String pillar,
        String tone,
        Integer impressions,
        Integer reach,
        Integer saved,
        Integer shares,
        Integer likes,
        Integer comments) {
}
