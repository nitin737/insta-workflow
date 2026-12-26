package com.instaworkflow.api.dto;

public record CreateInstagramAccountRequest(
        String igUserId,
        String handle,
        String displayName,
        String accessToken,
        String tokenExpiresAt) {}
