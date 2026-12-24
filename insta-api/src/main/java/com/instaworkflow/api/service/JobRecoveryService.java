package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class JobRecoveryService {

    private static final Logger log = LoggerFactory.getLogger(JobRecoveryService.class);
    private final JobRepository jobRepository;

    public JobRecoveryService(JobRepository jobRepository) {
        this.jobRepository = jobRepository;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void recoverInterruptedJobs() {
        List<Job> stuck = jobRepository.findByStatusIn(
                List.of(JobStatus.PENDING, JobStatus.GENERATING, JobStatus.RENDERING, JobStatus.PUBLISHING));
        if (stuck.isEmpty()) {
            return;
        }
        log.warn("Recovering {} interrupted jobs after startup", stuck.size());
        for (Job job : stuck) {
            JobStatus previousStatus = job.getStatus();
            JobStatus target = previousStatus == JobStatus.PUBLISHING ? JobStatus.PUBLISH_FAILED : JobStatus.FAILED;
            job.setStatus(target);
            job.setErrorMessage("Interrupted by server restart while in " + previousStatus);
            jobRepository.save(job);
        }
    }
}
