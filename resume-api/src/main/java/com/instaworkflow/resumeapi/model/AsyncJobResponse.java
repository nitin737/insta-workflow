package com.instaworkflow.resumeapi.model;

import java.util.UUID;

public record AsyncJobResponse(
    UUID jobId,
    GenerationJobStatus status
) {}
