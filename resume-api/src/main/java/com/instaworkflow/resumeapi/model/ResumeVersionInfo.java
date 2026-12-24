package com.instaworkflow.resumeapi.model;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDateTime;
import java.util.UUID;

public record ResumeVersionInfo(
    UUID id,
    Integer versionNumber,
    JsonNode jsonPayload,
    LocalDateTime createdAt
) {}
