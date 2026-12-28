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
@Table(name = "ai_reel_snapshots")
@Getter
@Setter
@NoArgsConstructor
public class AiReelSnapshotEntity {
    @Id
    private UUID id;

    @Column(name = "project_id", nullable = false)
    private UUID projectId;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "project_version", nullable = false)
    private Integer projectVersion;

    @Column(name = "approval_json", columnDefinition = "TEXT", nullable = false)
    private String approvalJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
