package com.instaworkflow.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "threads_auto_queue_topics",
        indexes = {
                @Index(name = "idx_threads_aq_topics_lookup",
                        columnList = "tenant_id, status, post_style, sort_order")
        })
public class ThreadsAutoQueueTopic {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "threads_account_id")
    private UUID threadsAccountId;

    @Column(nullable = false, length = 255)
    private String topic;

    @Column(length = 128)
    private String pillar;

    @Column(length = 64)
    private String tone;

    @Column(name = "post_style", nullable = false, length = 32)
    private String postStyle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private AutoQueueTopicStatus status = AutoQueueTopicStatus.PENDING;

    @Column(name = "used_job_id")
    private UUID usedJobId;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private AutoQueueTopicSource source = AutoQueueTopicSource.MANUAL;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public Long getTenantId() {
        return tenantId;
    }

    public void setTenantId(Long tenantId) {
        this.tenantId = tenantId;
    }

    public UUID getThreadsAccountId() {
        return threadsAccountId;
    }

    public void setThreadsAccountId(UUID threadsAccountId) {
        this.threadsAccountId = threadsAccountId;
    }

    public String getTopic() {
        return topic;
    }

    public void setTopic(String topic) {
        this.topic = topic;
    }

    public String getPillar() {
        return pillar;
    }

    public void setPillar(String pillar) {
        this.pillar = pillar;
    }

    public String getTone() {
        return tone;
    }

    public void setTone(String tone) {
        this.tone = tone;
    }

    public String getPostStyle() {
        return postStyle;
    }

    public void setPostStyle(String postStyle) {
        this.postStyle = postStyle;
    }

    public AutoQueueTopicStatus getStatus() {
        return status;
    }

    public void setStatus(AutoQueueTopicStatus status) {
        this.status = status;
    }

    public UUID getUsedJobId() {
        return usedJobId;
    }

    public void setUsedJobId(UUID usedJobId) {
        this.usedJobId = usedJobId;
    }

    public int getSortOrder() {
        return sortOrder;
    }

    public void setSortOrder(int sortOrder) {
        this.sortOrder = sortOrder;
    }

    public AutoQueueTopicSource getSource() {
        return source;
    }

    public void setSource(AutoQueueTopicSource source) {
        this.source = source;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
