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
@Table(name = "ai_reel_progress_events")
@Getter
@Setter
@NoArgsConstructor
public class AiReelProgressEventEntity {
    @Id
    private UUID id;
    @Column(name = "job_id", nullable = false)
    private UUID jobId;
    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;
    @Column(name = "sequence_number", nullable = false)
    private Integer sequence;
    @Column(name = "stage_name", length = 64)
    private String stageName;
    @Column(nullable = false, length = 32)
    private String state;
    @Column(nullable = false)
    private Integer progress;
    @Column(name = "payload_json", columnDefinition = "TEXT")
    private String payloadJson;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
