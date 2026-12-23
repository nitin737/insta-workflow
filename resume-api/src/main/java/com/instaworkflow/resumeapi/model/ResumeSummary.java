package com.instaworkflow.resumeapi.model;

import java.time.LocalDateTime;
import java.util.UUID;

public record ResumeSummary(
    UUID id,
    String title,
    Integer version,
    String defaultTemplateId,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
