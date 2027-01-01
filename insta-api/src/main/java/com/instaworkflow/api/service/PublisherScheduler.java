package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

@Service
public class PublisherScheduler {

    private static final Logger log = LoggerFactory.getLogger(PublisherScheduler.class);
    private final JobRepository jobRepository;
    private final InstagramPublisherService publisherService;
    private final ThreadsPublisherService threadsPublisherService;
    private final JobEventService jobEventService;
    private final NotificationService notificationService;
    private final Clock clock;

    public PublisherScheduler(
            JobRepository jobRepository,
            InstagramPublisherService publisherService,
            JobEventService jobEventService) {
        this(jobRepository, publisherService, null, jobEventService, null, Clock.systemUTC());
    }

    public PublisherScheduler(
            JobRepository jobRepository,
            InstagramPublisherService publisherService,
            JobEventService jobEventService,
            NotificationService notificationService) {
        this(jobRepository, publisherService, null, jobEventService, notificationService, Clock.systemUTC());
    }

    public PublisherScheduler(
            JobRepository jobRepository,
            InstagramPublisherService publisherService,
            JobEventService jobEventService,
            NotificationService notificationService,
            Clock clock) {
        this(jobRepository, publisherService, null, jobEventService, notificationService, clock);
    }

    @Autowired
    public PublisherScheduler(
            JobRepository jobRepository,
            InstagramPublisherService publisherService,
            ThreadsPublisherService threadsPublisherService,
            JobEventService jobEventService,
            NotificationService notificationService,
            Clock clock) {
        this.jobRepository = jobRepository;
        this.publisherService = publisherService;
        this.threadsPublisherService = threadsPublisherService;
        this.jobEventService = jobEventService;
        this.notificationService = notificationService;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Scheduled(initialDelayString = "${instagram.scheduler.initial-delay-ms:30000}", fixedDelay = 60000)
    public void schedulePublishing() {
        log.debug("Checking for approved jobs ready to publish...");
        Instant now = Instant.now(clock);
        List<Job> readyJobs = jobRepository.findReadyToPublish(JobStatus.APPROVED, now);

        if (!readyJobs.isEmpty()) {
            log.info("Found {} approved jobs ready for publishing", readyJobs.size());
            for (Job job : readyJobs) {
                publishJob(job, false);
            }
        }

        if (threadsPublisherService != null) {
            List<Job> readyThreads = jobRepository.findReadyToPublishToThreads(ThreadsPublishStatus.PENDING, now);
            if (!readyThreads.isEmpty()) {
                log.info("Found {} jobs ready for Threads publishing", readyThreads.size());
                for (Job job : readyThreads) {
                    publishJobToThreads(job, false);
                }
            }
        }
    }

    public Job publishJobToThreads(Job job, boolean throwIfAlreadyClaimed) {
        if (threadsPublisherService == null) {
            throw new IllegalStateException("ThreadsPublisherService is not configured.");
        }
        try {
            if (threadsPublisherService.isDryRun()) {
                threadsPublisherService.publish(job);
                return job;
            }
            int claimed = jobRepository.transitionThreadsStatus(
                    job.getId(), ThreadsPublishStatus.PENDING, ThreadsPublishStatus.PUBLISHING);
            if (claimed == 0) {
                if (throwIfAlreadyClaimed) {
                    throw new IllegalStateException(
                            "Job " + job.getId() + " is already publishing to Threads or not PENDING");
                }
                log.info("Skipping Threads publish for job {}: already claimed", job.getId());
                return job;
            }
            job.setThreadsStatus(ThreadsPublishStatus.PUBLISHING);
            threadsPublisherService.publish(job);
            job.setThreadsStatus(ThreadsPublishStatus.PUBLISHED);
            job.setThreadsErrorMessage(null);
            jobRepository.save(job);
            return job;
        } catch (AccountCredentialException ex) {
            String safeMessage = SecretRedactor.redact(ex.getMessage());
            log.error("Threads credential failure for job {}: {}", job.getId(), safeMessage);
            markThreadsPublishFailed(job, safeMessage);
            return job;
        } catch (Exception ex) {
            String safeMessage = SecretRedactor.redact(ex.getMessage());
            if (threadsPublisherService.isDryRun()) {
                log.warn("Threads dry-run validation failed for job {}: {}", job.getId(), safeMessage);
                job.setThreadsErrorMessage(safeMessage);
                jobRepository.save(job);
                return job;
            }
            log.error("Failed to publish job {} to Threads: {}", job.getId(), safeMessage);
            markThreadsPublishFailed(job, safeMessage);
            return job;
        }
    }

    private void markThreadsPublishFailed(Job job, String safeMessage) {
        job.setThreadsErrorMessage(safeMessage);
        job.setThreadsStatus(ThreadsPublishStatus.PUBLISH_FAILED);
        jobRepository.save(job);
    }

    public Job publishJob(Job job) {
        return publishJob(job, true);
    }

    public Job publishJob(Job job, boolean throwIfAlreadyClaimed) {
        try {
            if (publisherService.isDryRun()) {
                publisherService.publish(job);
                jobEventService.publish(
                        job.getId(),
                        JobStatus.APPROVED,
                        "Dry-run validated (instagram.dry-run=true); media_publish skipped");
                return job;
            }
            int claimed = jobRepository.transitionStatus(job.getId(), JobStatus.APPROVED, JobStatus.PUBLISHING);
            if (claimed == 0) {
                if (throwIfAlreadyClaimed) {
                    throw new IllegalStateException(
                            "Job " + job.getId() + " is already publishing or no longer APPROVED");
                }
                log.info("Skipping job {}: already claimed by another publisher", job.getId());
                return job;
            }
            job.setStatus(JobStatus.PUBLISHING);
            String label = (job.getMediaFormat() == null || job.getMediaFormat().isBlank()
                    || "CAROUSEL".equalsIgnoreCase(job.getMediaFormat().trim()))
                    ? "carousel"
                    : job.getMediaFormat().trim();
            jobEventService.publish(job.getId(), JobStatus.PUBLISHING, "Publishing " + label + " to Instagram");
            publisherService.publish(job);
            updateJobStatus(job, JobStatus.PUBLISHED, "Published to Instagram");
            return job;
        } catch (AccountCredentialException ex) {
            String safeMessage = SecretRedactor.redact(ex.getMessage());
            log.error("Credential failure publishing job {}: {}", job.getId(), safeMessage);
            markPublishFailed(job, safeMessage);
            return job;
        } catch (IllegalStateException conflict) {
            if (throwIfAlreadyClaimed && job.getStatus() == JobStatus.APPROVED) {
                throw conflict;
            }
            String safeMessage = SecretRedactor.redact(conflict.getMessage());
            if (publisherService.isDryRun()) {
                log.warn("Dry-run validation failed for job {}: {}", job.getId(), safeMessage);
                jobEventService.publish(job.getId(), JobStatus.APPROVED, "Dry-run validation failed: " + safeMessage);
                return job;
            }
            log.error("Failed to publish job {}: {}", job.getId(), safeMessage);
            markPublishFailed(job, safeMessage);
            return job;
        } catch (Exception e) {
            String safeMessage = SecretRedactor.redact(e.getMessage());
            if (publisherService.isDryRun()) {
                log.warn("Dry-run validation failed for job {}: {}", job.getId(), safeMessage);
                jobEventService.publish(job.getId(), JobStatus.APPROVED, "Dry-run validation failed: " + safeMessage);
                return job;
            }
            log.error("Failed to publish job {}: {}", job.getId(), safeMessage);
            markPublishFailed(job, safeMessage);
            return job;
        }
    }

    private void markPublishFailed(Job job, String safeMessage) {
        job.setErrorMessage(safeMessage);
        updateJobStatus(job, JobStatus.PUBLISH_FAILED, safeMessage);
        if (notificationService != null) {
            notificationService.notifyPublishFailed(job);
        }
    }

    private void updateJobStatus(Job job, JobStatus status, String message) {
        String safeMessage = SecretRedactor.redact(message);
        job.setStatus(status);
        jobRepository.save(job);
        jobEventService.publish(job.getId(), status, safeMessage);
        log.debug("Updated job {} status to {}", job.getId(), status);
    }
}
