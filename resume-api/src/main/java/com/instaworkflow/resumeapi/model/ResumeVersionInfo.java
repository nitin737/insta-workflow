package com.instaworkflow.resumeapi.model;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.UUID;

public record ResumeVersionInfo(
    UUID id,
    Integer versionNumber,
    JsonNode jsonPayload,
    Instant createdAt
) {}
