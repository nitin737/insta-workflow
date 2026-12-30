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
@Table(name = "ai_reel_policy_results")
@Getter
@Setter
@NoArgsConstructor
public class AiReelPolicyResultEntity {
    @Id
    private UUID id;

    @Column(name = "job_id", nullable = false)
    private UUID jobId;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(nullable = false, length = 32)
    private String phase;

    @Column(name = "policy_version", nullable = false, length = 64)
    private String policyVersion;

    @Column(nullable = false, length = 64)
    private String area;

    @Column(nullable = false, length = 32)
    private String status;

    @Column(nullable = false, length = 64)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String remediation;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
