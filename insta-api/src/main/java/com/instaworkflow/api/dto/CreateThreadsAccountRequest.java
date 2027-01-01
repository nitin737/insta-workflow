package com.instaworkflow.api.dto;

public record CreateThreadsAccountRequest(
        String threadsUserId,
        String handle,
        String displayName,
        String accessToken,
        String tokenExpiresAt) {}
