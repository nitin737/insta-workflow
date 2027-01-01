package com.instaworkflow.api.dto;

import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;

import java.util.UUID;

public record ThreadsAccountResponse(
        UUID id,
        long tenantId,
        String threadsUserId,
        String handle,
        String displayName,
        InstagramAccountDerivedStatus status,
        String tokenExpiresAt,
        String tokenUpdatedAt,
        boolean tokenConfigured,
        String createdAt,
        String updatedAt) {}
