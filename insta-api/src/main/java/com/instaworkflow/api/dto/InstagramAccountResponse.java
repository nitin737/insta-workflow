package com.instaworkflow.api.dto;

import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;

import java.util.UUID;

public record InstagramAccountResponse(
        UUID id,
        long tenantId,
        String igUserId,
        String handle,
        String displayName,
        InstagramAccountDerivedStatus status,
        String tokenExpiresAt,
        String tokenUpdatedAt,
        boolean tokenConfigured,
        String createdAt,
        String updatedAt) {}
