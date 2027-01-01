package com.instaworkflow.api.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "jobs", indexes = {
        @Index(name = "idx_jobs_tenant_id", columnList = "tenant_id"),
        @Index(name = "idx_jobs_brand_kit_id", columnList = "brand_kit_id"),
        @Index(name = "idx_jobs_ig_account_id", columnList = "instagram_account_id"),
        @Index(name = "idx_jobs_threads_account_id", columnList = "threads_account_id"),
        @Index(name = "idx_jobs_threads_status", columnList = "threads_status"),
        @Index(name = "idx_jobs_source_job_id", columnList = "source_job_id")
})
public class Job {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "brand_kit_id", length = 128)
    private String brandKitId;

    @Column(name = "instagram_account_id")
    private UUID instagramAccountId;

    @Column(name = "threads_account_id")
    private UUID threadsAccountId;

    @Column(name = "publish_to_threads", nullable = false)
    private boolean publishToThreads = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "threads_status", length = 32)
    private ThreadsPublishStatus threadsStatus;

    @Column(name = "threads_container_id", length = 128)
    private String threadsContainerId;

    @Column(name = "threads_media_id", length = 128)
    private String threadsMediaId;

    @Column(name = "threads_text", columnDefinition = "TEXT")
    private String threadsText;

    @Column(name = "threads_error_message", columnDefinition = "TEXT")
    private String threadsErrorMessage;

    @Column(name = "media_format", length = 32, nullable = false)
    private String mediaFormat = "CAROUSEL";

    @Column(name = "source_job_id")
    private UUID sourceJobId;

    @Column(name = "aspect_ratio", length = 8)
    private String aspectRatio;

    private String topic;

    private String pillar;

    private String tone;

    private String templateName;

    @Enumerated(EnumType.STRING)
    private JobStatus status;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "job_image_urls", joinColumns = @JoinColumn(name = "job_id"))
    @Column(name = "url")
    private List<String> imageUrls;

    @Column(columnDefinition = "TEXT")
    private String carouselJson;

    @Column(columnDefinition = "TEXT")
    private String caption;

    @Column(columnDefinition = "TEXT")
    private String hashtags;

    private Instant scheduledAt;

    @Column(columnDefinition = "TEXT")
    private String errorMessage;

    private String pdfUrl;

    private Integer qaScore;

    @Column(columnDefinition = "TEXT")
    private String qaNotes;

    private String instagramContainerId;

    private String instagramMediaId;

    @Column(name = "video_url", columnDefinition = "TEXT")
    private String videoUrl;

    @Column(name = "cover_url", columnDefinition = "TEXT")
    private String coverUrl;

    @Column(name = "duration_seconds")
    private Double durationSeconds;

    @Column(name = "video_size_bytes")
    private Long videoSizeBytes;

    @Column(name = "audio_track_id", length = 64)
    private String audioTrackId;

    @Column(name = "reel_spec_json", columnDefinition = "TEXT")
    private String reelSpecJson;

    @CreationTimestamp
    @Column(updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    private Instant updatedAt;

    public Job() {}

    public Job(String topic, JobStatus status) {
        this.topic = topic;
        this.status = status;
    }

    @PrePersist
    @PreUpdate
    void ensureMediaFormatDefault() {
        if (this.mediaFormat == null || this.mediaFormat.isBlank()) {
            this.mediaFormat = "CAROUSEL";
        }
    }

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

    public String getBrandKitId() {
        return brandKitId;
    }

    public void setBrandKitId(String brandKitId) {
        this.brandKitId = brandKitId;
    }

    public UUID getInstagramAccountId() {
        return instagramAccountId;
    }

    public void setInstagramAccountId(UUID instagramAccountId) {
        this.instagramAccountId = instagramAccountId;
    }

    public UUID getThreadsAccountId() {
        return threadsAccountId;
    }

    public void setThreadsAccountId(UUID threadsAccountId) {
        this.threadsAccountId = threadsAccountId;
    }

    public boolean isPublishToThreads() {
        return publishToThreads;
    }

    public void setPublishToThreads(boolean publishToThreads) {
        this.publishToThreads = publishToThreads;
    }

    public ThreadsPublishStatus getThreadsStatus() {
        return threadsStatus;
    }

    public void setThreadsStatus(ThreadsPublishStatus threadsStatus) {
        this.threadsStatus = threadsStatus;
    }

    public String getThreadsContainerId() {
        return threadsContainerId;
    }

    public void setThreadsContainerId(String threadsContainerId) {
        this.threadsContainerId = threadsContainerId;
    }

    public String getThreadsMediaId() {
        return threadsMediaId;
    }

    public void setThreadsMediaId(String threadsMediaId) {
        this.threadsMediaId = threadsMediaId;
    }

    public String getThreadsText() {
        return threadsText;
    }

    public void setThreadsText(String threadsText) {
        this.threadsText = threadsText;
    }

    public String getThreadsErrorMessage() {
        return threadsErrorMessage;
    }

    public void setThreadsErrorMessage(String threadsErrorMessage) {
        this.threadsErrorMessage = threadsErrorMessage;
    }

    public String getMediaFormat() {
        return mediaFormat;
    }

    public void setMediaFormat(String mediaFormat) {
        this.mediaFormat = mediaFormat;
    }

    public UUID getSourceJobId() {
        return sourceJobId;
    }

    public void setSourceJobId(UUID sourceJobId) {
        this.sourceJobId = sourceJobId;
    }

    public String getAspectRatio() {
        return aspectRatio;
    }

    public void setAspectRatio(String aspectRatio) {
        this.aspectRatio = aspectRatio;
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

    public String getTemplateName() {
        return templateName;
    }

    public void setTemplateName(String templateName) {
        this.templateName = templateName;
    }

    public JobStatus getStatus() {
        return status;
    }

    public void setStatus(JobStatus status) {
        this.status = status;
    }

    public List<String> getImageUrls() {
        return imageUrls;
    }

    public void setImageUrls(List<String> imageUrls) {
        this.imageUrls = imageUrls;
    }

    public String getCarouselJson() {
        return carouselJson;
    }

    public void setCarouselJson(String carouselJson) {
        this.carouselJson = carouselJson;
    }

    public String getCaption() {
        return caption;
    }

    public void setCaption(String caption) {
        this.caption = caption;
    }

    public String getHashtags() {
        return hashtags;
    }

    public void setHashtags(String hashtags) {
        this.hashtags = hashtags;
    }

    public Instant getScheduledAt() {
        return scheduledAt;
    }

    public void setScheduledAt(Instant scheduledAt) {
        this.scheduledAt = scheduledAt;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void setErrorMessage(String errorMessage) {
        this.errorMessage = errorMessage;
    }

    public String getPdfUrl() {
        return pdfUrl;
    }

    public void setPdfUrl(String pdfUrl) {
        this.pdfUrl = pdfUrl;
    }

    public Integer getQaScore() {
        return qaScore;
    }

    public void setQaScore(Integer qaScore) {
        this.qaScore = qaScore;
    }

    public String getQaNotes() {
        return qaNotes;
    }

    public void setQaNotes(String qaNotes) {
        this.qaNotes = qaNotes;
    }

    public String getInstagramContainerId() {
        return instagramContainerId;
    }

    public void setInstagramContainerId(String instagramContainerId) {
        this.instagramContainerId = instagramContainerId;
    }

    public String getInstagramMediaId() {
        return instagramMediaId;
    }

    public void setInstagramMediaId(String instagramMediaId) {
        this.instagramMediaId = instagramMediaId;
    }

    public String getVideoUrl() {
        return videoUrl;
    }

    public void setVideoUrl(String videoUrl) {
        this.videoUrl = videoUrl;
    }

    public String getCoverUrl() {
        return coverUrl;
    }

    public void setCoverUrl(String coverUrl) {
        this.coverUrl = coverUrl;
    }

    public Double getDurationSeconds() {
        return durationSeconds;
    }

    public void setDurationSeconds(Double durationSeconds) {
        this.durationSeconds = durationSeconds;
    }

    public Long getVideoSizeBytes() {
        return videoSizeBytes;
    }

    public void setVideoSizeBytes(Long videoSizeBytes) {
        this.videoSizeBytes = videoSizeBytes;
    }

    public String getAudioTrackId() {
        return audioTrackId;
    }

    public void setAudioTrackId(String audioTrackId) {
        this.audioTrackId = audioTrackId;
    }

    public String getReelSpecJson() {
        return reelSpecJson;
    }

    public void setReelSpecJson(String reelSpecJson) {
        this.reelSpecJson = reelSpecJson;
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
