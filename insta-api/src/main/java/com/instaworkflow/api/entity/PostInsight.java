package com.instaworkflow.api.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "post_insights", indexes = {
        @Index(name = "idx_post_insights_ig_account_id", columnList = "instagram_account_id")
})
public class PostInsight {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private UUID jobId;

    @Column(name = "instagram_account_id")
    private UUID instagramAccountId;

    private String instagramMediaId;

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
    private LocalDateTime capturedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public UUID getJobId() { return jobId; }
    public void setJobId(UUID jobId) { this.jobId = jobId; }

    public UUID getInstagramAccountId() { return instagramAccountId; }
    public void setInstagramAccountId(UUID instagramAccountId) { this.instagramAccountId = instagramAccountId; }

    public String getInstagramMediaId() { return instagramMediaId; }
    public void setInstagramMediaId(String instagramMediaId) { this.instagramMediaId = instagramMediaId; }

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

    public LocalDateTime getCapturedAt() { return capturedAt; }
    public void setCapturedAt(LocalDateTime capturedAt) { this.capturedAt = capturedAt; }
}
