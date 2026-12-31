package com.instaworkflow.resumeapi.model;

import java.time.Instant;
import java.util.UUID;

public record ResumeSummary(
    UUID id,
    String title,
    Integer version,
    String defaultTemplateId,
    Instant createdAt,
    Instant updatedAt
) {}
