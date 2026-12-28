package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ai_reel_stages")
@Getter
@Setter
@NoArgsConstructor
public class AiReelStageEntity {
    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(nullable = false, length = 64)
    private String name;

    @Column(nullable = false, length = 32)
    private String status;

    @Column(name = "output_json", columnDefinition = "TEXT")
    private String outputJson;

    @Column(nullable = false)
    private Integer attempt = 1;

    @Column(nullable = false)
    private Integer progress = 0;

    @Column(name = "redacted_error", columnDefinition = "TEXT")
    private String redactedError;

    @Column(nullable = false)
    private Boolean retryable = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
