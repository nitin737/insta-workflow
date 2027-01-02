package com.instaworkflow.api.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "post_insights", indexes = {
        @Index(name = "idx_post_insights_ig_account_id", columnList = "instagram_account_id"),
        @Index(name = "idx_post_insights_platform", columnList = "platform"),
        @Index(name = "idx_post_insights_threads_account_id", columnList = "threads_account_id")
})
public class PostInsight {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private UUID jobId;

    @Column(name = "platform", nullable = false, length = 16)
    private String platform = "INSTAGRAM";

    @Column(name = "instagram_account_id")
    private UUID instagramAccountId;

    private String instagramMediaId;

    @Column(name = "threads_account_id")
    private UUID threadsAccountId;

    @Column(name = "threads_media_id", length = 128)
    private String threadsMediaId;

    private String pillar;

    private String tone;

    private int impressions;

    private int reach;

    private int saved;

    private int shares;

    private int likes;

    private int comments;

    private double engagementScore;

    @CreationTimestamp
    @Column(updatable = false)
    private Instant capturedAt;

    @PrePersist
    @PreUpdate
    void ensureDefaultPlatform() {
        if (this.platform == null || this.platform.isBlank()) {
            this.platform = "INSTAGRAM";
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public UUID getJobId() { return jobId; }
    public void setJobId(UUID jobId) { this.jobId = jobId; }

    public String getPlatform() { return platform; }
    public void setPlatform(String platform) { this.platform = platform; }

    public UUID getInstagramAccountId() { return instagramAccountId; }
    public void setInstagramAccountId(UUID instagramAccountId) { this.instagramAccountId = instagramAccountId; }

    public String getInstagramMediaId() { return instagramMediaId; }
    public void setInstagramMediaId(String instagramMediaId) { this.instagramMediaId = instagramMediaId; }

    public UUID getThreadsAccountId() { return threadsAccountId; }
    public void setThreadsAccountId(UUID threadsAccountId) { this.threadsAccountId = threadsAccountId; }

    public String getThreadsMediaId() { return threadsMediaId; }
    public void setThreadsMediaId(String threadsMediaId) { this.threadsMediaId = threadsMediaId; }

    public String getPillar() { return pillar; }
    public void setPillar(String pillar) { this.pillar = pillar; }

    public String getTone() { return tone; }
    public void setTone(String tone) { this.tone = tone; }

    public int getImpressions() { return impressions; }
    public void setImpressions(int impressions) { this.impressions = impressions; }

    public int getReach() { return reach; }
    public void setReach(int reach) { this.reach = reach; }

    public int getSaved() { return saved; }
    public void setSaved(int saved) { this.saved = saved; }

    public int getShares() { return shares; }
    public void setShares(int shares) { this.shares = shares; }

    public int getLikes() { return likes; }
    public void setLikes(int likes) { this.likes = likes; }

    public int getComments() { return comments; }
    public void setComments(int comments) { this.comments = comments; }

    public double getEngagementScore() { return engagementScore; }
    public void setEngagementScore(double engagementScore) { this.engagementScore = engagementScore; }

    public Instant getCapturedAt() { return capturedAt; }
    public void setCapturedAt(Instant capturedAt) { this.capturedAt = capturedAt; }
}
