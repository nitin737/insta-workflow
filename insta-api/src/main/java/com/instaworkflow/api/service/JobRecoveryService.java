package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.concurrent.CompletableFuture;

@Service
public class JobRecoveryService {

    private static final Logger log = LoggerFactory.getLogger(JobRecoveryService.class);
    private final JobRepository jobRepository;
    private final NotificationService notificationService;

    public JobRecoveryService(JobRepository jobRepository) {
        this(jobRepository, null);
    }

    @Autowired
    public JobRecoveryService(JobRepository jobRepository, NotificationService notificationService) {
        this.jobRepository = jobRepository;
        this.notificationService = notificationService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void recoverInterruptedJobs() {
        recoverInterruptedInstagramJobs();
        recoverInterruptedThreadsJobs();
    }

    private void recoverInterruptedInstagramJobs() {
        List<Job> stuck = jobRepository.findByStatusIn(
                List.of(JobStatus.PENDING, JobStatus.GENERATING, JobStatus.RENDERING, JobStatus.PUBLISHING));
        if (stuck.isEmpty()) {
            return;
        }
        log.warn("Recovering {} interrupted jobs after startup", stuck.size());
        for (Job job : stuck) {
            JobStatus previous = job.getStatus();
            boolean hasMediaId = previous == JobStatus.PUBLISHING
                    && job.getInstagramMediaId() != null
                    && !job.getInstagramMediaId().isBlank();
            if (hasMediaId) {
                int updated = jobRepository.recoverStatus(job.getId(), previous, JobStatus.PUBLISHED, null);
                if (updated == 0) {
                    log.info("Skipping recovery for job {}: status changed concurrently", job.getId());
                    continue;
                }
                job.setStatus(JobStatus.PUBLISHED);
                job.setErrorMessage(null);
                log.info("Recovered already-published job {} (instagramMediaId={}) to PUBLISHED",
                        job.getId(), job.getInstagramMediaId());
                continue;
            }
            JobStatus target = previous == JobStatus.PUBLISHING ? JobStatus.PUBLISH_FAILED : JobStatus.FAILED;
            String message = SecretRedactor.redact(buildRecoveryMessage(job, previous));
            int updated = jobRepository.recoverStatus(job.getId(), previous, target, message);
            if (updated == 0) {
                log.info("Skipping recovery for job {}: status changed concurrently", job.getId());
                continue;
            }
            job.setStatus(target);
            job.setErrorMessage(message);
            if (notificationService != null) {
                notifyAsync(job, target);
            }
        }
    }

    private void recoverInterruptedThreadsJobs() {
        List<Job> stuckThreads = jobRepository.findByThreadsStatus(ThreadsPublishStatus.PUBLISHING);
        if (stuckThreads.isEmpty()) {
            return;
        }
        log.warn("Recovering {} interrupted Threads publishes after startup", stuckThreads.size());
        for (Job job : stuckThreads) {
            boolean hasMediaId = job.getThreadsMediaId() != null && !job.getThreadsMediaId().isBlank();
            if (hasMediaId) {
                int updated = jobRepository.recoverThreadsStatus(
                        job.getId(), ThreadsPublishStatus.PUBLISHING, ThreadsPublishStatus.PUBLISHED, null);
                if (updated > 0) {
                    job.setThreadsStatus(ThreadsPublishStatus.PUBLISHED);
                    job.setThreadsErrorMessage(null);
                    log.info("Recovered already-published Threads job {} (threadsMediaId={}) to PUBLISHED",
                            job.getId(), job.getThreadsMediaId());
                }
                continue;
            }
            String message = SecretRedactor.redact(buildThreadsRecoveryMessage(job));
            int updated = jobRepository.recoverThreadsStatus(
                    job.getId(), ThreadsPublishStatus.PUBLISHING, ThreadsPublishStatus.PUBLISH_FAILED, message);
            if (updated > 0) {
                job.setThreadsStatus(ThreadsPublishStatus.PUBLISH_FAILED);
                job.setThreadsErrorMessage(message);
            }
        }
    }

    private static String buildThreadsRecoveryMessage(Job job) {
        String containerId = job.getThreadsContainerId();
        String jobId = job.getId() != null ? job.getId().toString() : "<jobId>";
        if (containerId != null && !containerId.isBlank()) {
            return "Interrupted by server restart while publishing to Threads (threadsContainerId=" + containerId
                    + "). Verify on Threads before retrying. Use POST /api/v1/carousels/"
                    + jobId + "/retry-threads (keep resetContainer=false) to resume safely.";
        }
        return "Interrupted by server restart while publishing to Threads before a container ID was persisted. "
                + "Retry via POST /api/v1/carousels/" + jobId + "/retry-threads.";
    }

    protected void notifyAsync(Job job, JobStatus target) {
        CompletableFuture.runAsync(() -> {
            if (target == JobStatus.PUBLISH_FAILED) {
                notificationService.notifyPublishFailed(job);
            } else {
                notificationService.notifyJobFailed(job);
            }
        });
    }

    private static String buildRecoveryMessage(Job job, JobStatus previous) {
        if (previous != JobStatus.PUBLISHING) {
            return "Interrupted by server restart while in " + previous;
        }
        String containerId = job.getInstagramContainerId();
        String jobId = job.getId() != null ? job.getId().toString() : "<jobId>";
        if (containerId != null && !containerId.isBlank()) {
            return "Interrupted by server restart while in PUBLISHING (instagramContainerId=" + containerId
                    + "). Verify on Instagram whether this post went live before retrying. Use POST /api/v1/carousels/"
                    + jobId + "/retry (keep resetContainer=false) to resume safely; only pass resetContainer=true if confirmed not published. "
                    + "If SCHEDULING_ENABLED=false, trigger POST /api/v1/carousels/" + jobId + "/publish-now after retry.";
        }
        return "Interrupted by server restart while in PUBLISHING before a Meta container ID was persisted. "
                + "Verify on Instagram if unsure, then retry via POST /api/v1/carousels/" + jobId + "/retry "
                + "(and /publish-now if SCHEDULING_ENABLED=false).";
    }
}
