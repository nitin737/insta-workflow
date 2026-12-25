package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class PublisherScheduler {

    private static final Logger log = LoggerFactory.getLogger(PublisherScheduler.class);
    private final JobRepository jobRepository;
    private final InstagramPublisherService publisherService;
    private final JobEventService jobEventService;

    public PublisherScheduler(
            JobRepository jobRepository,
            InstagramPublisherService publisherService,
            JobEventService jobEventService) {
        this.jobRepository = jobRepository;
        this.publisherService = publisherService;
        this.jobEventService = jobEventService;
    }

    @Scheduled(fixedDelay = 60000)
    public void schedulePublishing() {
        log.debug("Checking for approved jobs ready to publish...");
        List<Job> readyJobs = jobRepository.findReadyToPublish(JobStatus.APPROVED, LocalDateTime.now());

        if (readyJobs.isEmpty()) {
            return;
        }

        log.info("Found {} approved jobs ready for publishing", readyJobs.size());

        for (Job job : readyJobs) {
            publishJob(job, false);
        }
    }

    public Job publishJob(Job job) {
        return publishJob(job, true);
    }

    public Job publishJob(Job job, boolean throwIfAlreadyClaimed) {
        try {
            if (publisherService.isDryRun()) {
                publisherService.publishCarousel(job);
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
            jobEventService.publish(job.getId(), JobStatus.PUBLISHING, "Publishing carousel to Instagram");
            publisherService.publishCarousel(job);
            updateJobStatus(job, JobStatus.PUBLISHED, "Published to Instagram");
            return job;
        } catch (IllegalStateException conflict) {
            if (throwIfAlreadyClaimed && job.getStatus() == JobStatus.APPROVED) {
                throw conflict;
            }
            log.error("Failed to publish job {}: {}", job.getId(), conflict.getMessage(), conflict);
            job.setErrorMessage(conflict.getMessage());
            updateJobStatus(job, JobStatus.PUBLISH_FAILED, conflict.getMessage());
            return job;
        } catch (Exception e) {
            log.error("Failed to publish job {}: {}", job.getId(), e.getMessage(), e);
            job.setErrorMessage(e.getMessage());
            updateJobStatus(job, JobStatus.PUBLISH_FAILED, e.getMessage());
            return job;
        }
    }

    private void updateJobStatus(Job job, JobStatus status, String message) {
        job.setStatus(status);
        jobRepository.save(job);
        jobEventService.publish(job.getId(), status, message);
        log.debug("Updated job {} status to {}", job.getId(), status);
    }
}
