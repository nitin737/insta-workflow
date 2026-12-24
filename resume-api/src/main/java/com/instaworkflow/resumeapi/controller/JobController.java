package com.instaworkflow.resumeapi.controller;

import com.instaworkflow.resumeapi.exception.ResourceNotFoundException;
import com.instaworkflow.resumeapi.model.JobStatusResponse;
import com.instaworkflow.resumeapi.repository.GenerationJobRepository;
import com.instaworkflow.resumeapi.security.AuthenticatedTenant;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/jobs")
@Tag(name = "Jobs API", description = "Endpoints for checking status of asynchronous resume generation jobs")
public class JobController {

    private final GenerationJobRepository generationJobRepository;

    public JobController(GenerationJobRepository generationJobRepository) {
        this.generationJobRepository = generationJobRepository;
    }

    @GetMapping
    @Operation(summary = "List generation jobs", description = "Lists async generation jobs for the authenticated tenant")
    public Page<JobStatusResponse> listJobs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        int safeSize = Math.min(Math.max(size, 1), 100);
        return generationJobRepository
                .findAllByTenantIdOrderByCreatedAtDesc(tenant.tenantId(), PageRequest.of(Math.max(page, 0), safeSize))
                .map(JobStatusResponse::from);
    }

    @GetMapping("/{jobId}")
    @Operation(summary = "Get job status", description = "Retrieves the current status of an async generation job by ID")
    public JobStatusResponse getJob(@PathVariable UUID jobId, Authentication authentication) {
        AuthenticatedTenant tenant = AuthenticatedTenant.fromAuthentication(authentication);
        return generationJobRepository.findByIdAndTenantId(jobId, tenant.tenantId())
                .map(JobStatusResponse::from)
                .orElseThrow(() -> new ResourceNotFoundException("Job not found: " + jobId));
    }
}
