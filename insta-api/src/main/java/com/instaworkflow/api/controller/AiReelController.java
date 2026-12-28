package com.instaworkflow.api.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.entity.AiReelJobEntity;
import com.instaworkflow.api.entity.AiReelProjectEntity;
import com.instaworkflow.api.entity.AiReelSnapshotEntity;
import com.instaworkflow.api.entity.AiReelStageEntity;
import com.instaworkflow.api.entity.AiReelProgressEventEntity;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.repository.AiReelJobRepository;
import com.instaworkflow.api.repository.AiReelProjectRepository;
import com.instaworkflow.api.repository.AiReelSnapshotRepository;
import com.instaworkflow.api.repository.AiReelStageRepository;
import com.instaworkflow.api.repository.AiReelProgressEventRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import jakarta.persistence.OptimisticLockException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/ai-reels")
public class AiReelController {
    private static final long DEFAULT_TENANT_ID = 1L;

    private final AiReelProjectRepository projectRepository;
    private final AiReelSnapshotRepository snapshotRepository;
    private final AiReelJobRepository jobRepository;
    private final AiReelStageRepository stageRepository;
    private final AiReelProgressEventRepository progressEventRepository;
    private final InstagramAccountRepository instagramAccountRepository;
    private final BrandKitRepository brandKitRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public AiReelController(AiReelProjectRepository projectRepository,
                             AiReelSnapshotRepository snapshotRepository,
                             AiReelJobRepository jobRepository,
                             AiReelStageRepository stageRepository,
                             AiReelProgressEventRepository progressEventRepository,
                             InstagramAccountRepository instagramAccountRepository,
                             BrandKitRepository brandKitRepository) {
        this.projectRepository = projectRepository;
        this.snapshotRepository = snapshotRepository;
        this.jobRepository = jobRepository;
        this.stageRepository = stageRepository;
        this.progressEventRepository = progressEventRepository;
        this.instagramAccountRepository = instagramAccountRepository;
        this.brandKitRepository = brandKitRepository;
    }

    @GetMapping("/projects")
    public List<Map<String, Object>> listProjects() {
        return projectRepository.findByTenantIdOrderByUpdatedAtDesc(DEFAULT_TENANT_ID).stream()
                .map(this::projectResponse)
                .toList();
    }

    @PostMapping("/projects")
    public ResponseEntity<?> createProject(@RequestBody(required = false) Map<String, Object> request) {
        if (request == null) {
            return badRequest("Request body is required.");
        }
        JsonNode requestNode = objectMapper.valueToTree(request);
        JsonNode state = requestNode.path("state");
        if (state.isMissingNode()) {
            state = objectMapper.createObjectNode();
        }
        if (containsCredentialKey(state)) {
            return badRequest("Credentials and provider secrets must not be persisted.");
        }
        Instant now = Instant.now();
        AiReelProjectEntity project = new AiReelProjectEntity();
        project.setId(UUID.randomUUID());
        project.setTenantId(DEFAULT_TENANT_ID);
        project.setVersion(1);
        project.setName(text(requestNode, "name"));
        project.setStateJson(jsonText(state));
        project.setCreatedAt(now);
        project.setUpdatedAt(now);
        projectRepository.save(project);
        return ResponseEntity.ok(projectResponse(project));
    }

    @GetMapping("/projects/{id}")
    public ResponseEntity<?> getProject(@PathVariable UUID id) {
        return projectRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .<ResponseEntity<?>>map(project -> ResponseEntity.ok(projectResponse(project)))
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "AI Reel project was not found.")));
    }

    @PutMapping("/projects/{id}")
    public ResponseEntity<?> updateProject(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> request) {
        if (request == null || !request.containsKey("version") || !request.containsKey("state")) {
            return badRequest("version and state are required.");
        }
        JsonNode requestNode = objectMapper.valueToTree(request);
        var projectResult = projectRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (projectResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel project was not found."));
        }
        AiReelProjectEntity project = projectResult.get();
        if (project.getVersion() != requestNode.get("version").intValue()) {
            return ResponseEntity.status(409).body(Map.of("error", "Project changed. Reload before saving."));
        }
        JsonNode state = requestNode.get("state");
        if (containsCredentialKey(state)) {
            return badRequest("Credentials and provider secrets must not be persisted.");
        }
        project.setName(request.containsKey("name") ? text(requestNode, "name") : project.getName());
        project.setStateJson(jsonText(state));
        project.setUpdatedAt(Instant.now());
        try {
            projectRepository.saveAndFlush(project);
            return ResponseEntity.ok(projectResponse(project));
        } catch (ObjectOptimisticLockingFailureException | OptimisticLockException | org.hibernate.StaleObjectStateException ex) {
            return ResponseEntity.status(409).body(Map.of("error", "Project changed. Reload before saving."));
        }
    }

    @PostMapping("/projects/{id}/snapshots")
    public ResponseEntity<?> createSnapshot(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> request) {
        var projectResult = projectRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (projectResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel project was not found."));
        }
        if (request == null || !request.containsKey("approval")) {
            return badRequest("approval is required.");
        }
        JsonNode requestNode = objectMapper.valueToTree(request);
        if (containsCredentialKey(requestNode.get("approval"))) {
            return badRequest("Credentials and provider secrets must not be persisted.");
        }
        if (!requestNode.path("approval").path("approved").asBoolean(false)) {
            return badRequest("approval.approved must be true.");
        }
        AiReelProjectEntity project = projectResult.get();
        ResponseEntity<?> approvalCheck = validateApproval(project, requestNode.get("approval"));
        if (approvalCheck != null) {
            return approvalCheck;
        }
        AiReelSnapshotEntity snapshot = new AiReelSnapshotEntity();
        snapshot.setId(UUID.randomUUID());
        snapshot.setProjectId(project.getId());
        snapshot.setTenantId(DEFAULT_TENANT_ID);
        snapshot.setProjectVersion(project.getVersion());
        snapshot.setApprovalJson(jsonText(requestNode.get("approval")));
        snapshot.setCreatedAt(Instant.now());
        snapshotRepository.save(snapshot);
        return ResponseEntity.ok(snapshotResponse(snapshot));
    }

    @GetMapping("/projects/{id}/snapshots")
    public ResponseEntity<?> listSnapshots(@PathVariable UUID id) {
        if (projectRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID).isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel project was not found."));
        }
        return ResponseEntity.ok(snapshotRepository.findByProjectIdAndTenantIdOrderByCreatedAtDesc(id, DEFAULT_TENANT_ID)
                .stream().map(this::snapshotResponse).toList());
    }

    @PostMapping("/projects/{id}/jobs")
    public ResponseEntity<?> createJob(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> request) {
        var projectResult = projectRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID);
        if (projectResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel project was not found."));
        }
        AiReelProjectEntity project = projectResult.get();
        var snapshots = snapshotRepository.findByProjectIdAndTenantIdOrderByCreatedAtDesc(id, DEFAULT_TENANT_ID);
        AiReelSnapshotEntity approvedSnapshot = null;
        if (request != null && request.get("snapshotId") != null) {
            UUID snapshotId = parseUuid(String.valueOf(request.get("snapshotId")));
            if (snapshotId != null) {
                approvedSnapshot = snapshots.stream().filter(s -> s.getId().equals(snapshotId)).findFirst().orElse(null);
            }
        } else if (!snapshots.isEmpty()) {
            approvedSnapshot = snapshots.get(0);
        }
        if (approvedSnapshot == null
                || !project.getVersion().equals(approvedSnapshot.getProjectVersion())
                || validateApproval(project, readJson(approvedSnapshot.getApprovalJson())) != null) {
            return badRequest("An approved storyboard snapshot is required before job creation.");
        }
        if (request == null || request.get("instagramAccountId") == null) {
            return badRequest("A valid instagramAccountId is required for queue/export handoff.");
        }
        UUID accountId = parseUuid(String.valueOf(request.get("instagramAccountId")));
        if (accountId == null || instagramAccountRepository.findByIdAndTenantId(accountId, DEFAULT_TENANT_ID).isEmpty()) {
            return badRequest("The Instagram account is not valid for tenant 1.");
        }
        String brandKitId = request.get("brandKitId") == null ? null : String.valueOf(request.get("brandKitId"));
        ResponseEntity<?> brandCheck = validateBrandKit(accountId, brandKitId);
        if (brandCheck != null) {
            return brandCheck;
        }
        Instant now = Instant.now();
        AiReelJobEntity job = new AiReelJobEntity();
        job.setId(UUID.randomUUID());
        job.setProjectId(id);
        job.setTenantId(DEFAULT_TENANT_ID);
        job.setStatus(request.get("status") == null ? "QUEUED" : String.valueOf(request.get("status")));
        job.setResumable(!"CANCELLED".equals(job.getStatus()));
        job.setInstagramAccountId(accountId);
        job.setBrandKitId(brandKitId);
        job.setCreatedAt(now);
        job.setUpdatedAt(now);
        jobRepository.save(job);
        initializeStages(job);
        emitEvent(job, null, job.getStatus(), 0, null);
        return ResponseEntity.ok(jobResponse(job));
    }

    private static final List<String> ORCHESTRATION_STAGES = List.of(
            "finalization", "assets", "narration", "subtitles", "composition", "export-validation");

    @GetMapping("/jobs/{jobId}")
    public ResponseEntity<?> getJob(@PathVariable UUID jobId) {
        var jobResult = jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID);
        if (jobResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        AiReelJobEntity job = jobResult.get();
        Map<String, Object> response = new LinkedHashMap<>(jobResponse(job));
        response.put("stages", stageRepository.findByJobIdAndTenantIdOrderByCreatedAtAsc(jobId, DEFAULT_TENANT_ID)
                .stream().map(this::stageResponse).toList());
        response.put("resumable", Boolean.TRUE.equals(job.getResumable()));
        response.put("freshRunRequired", "CANCELLED".equals(job.getStatus()) || "FAILED".equals(job.getStatus()));
        return ResponseEntity.ok(response);
    }

    @GetMapping("/jobs/{jobId}/events")
    public ResponseEntity<?> getEvents(@PathVariable UUID jobId) {
        if (jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID).isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        return ResponseEntity.ok(progressEventRepository
                .findByJobIdAndTenantIdOrderBySequenceAsc(jobId, DEFAULT_TENANT_ID)
                .stream().map(this::eventResponse).toList());
    }

    @PostMapping({"/jobs/{jobId}/start", "/jobs/{jobId}/run"})
    public synchronized ResponseEntity<?> startJob(@PathVariable UUID jobId,
                                      @RequestBody(required = false) Map<String, Object> request) {
        var jobResult = jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID);
        if (jobResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        AiReelJobEntity job = jobResult.get();
        if (!"QUEUED".equals(job.getStatus())) {
            return ResponseEntity.status(409).body(Map.of(
                    "error", "This job cannot be resumed. Start a fresh approved run."));
        }
        String failStage = request == null ? null : normalizeStageName(String.valueOf(request.getOrDefault("failStage", "")));
        job.setStatus("RUNNING");
        job.setUpdatedAt(Instant.now());
        jobRepository.save(job);
        emitEvent(job, null, "RUNNING", 0, null);
        runStages(job, failStage);
        return ResponseEntity.ok(jobResponse(job));
    }

    @PostMapping("/jobs/{jobId}/cancel")
    public synchronized ResponseEntity<?> cancelJob(@PathVariable UUID jobId) {
        var jobResult = jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID);
        if (jobResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        AiReelJobEntity job = jobResult.get();
        if ("COMPLETED".equals(job.getStatus()) || "CANCELLED".equals(job.getStatus())) {
            return ResponseEntity.status(409).body(Map.of("error", "Only running or queued jobs can be cancelled."));
        }
        for (AiReelStageEntity stage : stageRepository.findByJobIdAndTenantIdOrderByCreatedAtAsc(jobId, DEFAULT_TENANT_ID)) {
            if (!"COMPLETED".equals(stage.getStatus())) {
                stage.setStatus("CANCELLED");
                stage.setProgress(0);
                stage.setUpdatedAt(Instant.now());
                stageRepository.save(stage);
                emitEvent(job, stage.getName(), "CANCELLED", 0, null);
            }
        }
        job.setStatus("CANCELLED");
        job.setResumable(false);
        job.setUpdatedAt(Instant.now());
        jobRepository.save(job);
        emitEvent(job, null, "CANCELLED", 0, null);
        return ResponseEntity.ok(jobResponse(job));
    }

    @PostMapping({"/jobs/{jobId}/stages/{stageName}/retry", "/jobs/{jobId}/retry/{stageName}"})
    public synchronized ResponseEntity<?> retryStage(@PathVariable UUID jobId, @PathVariable String stageName) {
        var jobResult = jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID);
        if (jobResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        String canonicalName = normalizeStageName(stageName);
        if (!ORCHESTRATION_STAGES.contains(canonicalName)) {
            return badRequest("Unknown Reel stage.");
        }
        AiReelJobEntity job = jobResult.get();
        if ("CANCELLED".equals(job.getStatus())) {
            return ResponseEntity.status(409).body(Map.of("error", "Cancelled jobs are non-resumable."));
        }
        var stageResult = stageRepository.findByJobIdAndTenantIdAndName(jobId, DEFAULT_TENANT_ID, canonicalName);
        if (stageResult.isEmpty()) {
            return badRequest("Stage was not found.");
        }
        AiReelStageEntity stage = stageResult.get();
        if (!"FAILED".equals(stage.getStatus()) || !Boolean.TRUE.equals(stage.getRetryable())) {
            return ResponseEntity.status(409).body(Map.of("error", "Only failed retryable stages can be retried."));
        }
        job.setStatus("RUNNING");
        job.setUpdatedAt(Instant.now());
        jobRepository.save(job);
        stage.setAttempt(stage.getAttempt() + 1);
        stage.setStatus("QUEUED");
        stage.setProgress(0);
        stage.setRedactedError(null);
        stage.setUpdatedAt(Instant.now());
        stageRepository.save(stage);
        emitEvent(job, stage.getName(), "QUEUED", 0, null);

        int stageIndex = ORCHESTRATION_STAGES.indexOf(canonicalName);
        for (int i = stageIndex + 1; i < ORCHESTRATION_STAGES.size(); i++) {
            stageRepository.findByJobIdAndTenantIdAndName(jobId, DEFAULT_TENANT_ID, ORCHESTRATION_STAGES.get(i))
                    .ifPresent(downstream -> {
                        downstream.setStatus("QUEUED");
                        downstream.setProgress(0);
                        downstream.setRedactedError(null);
                        downstream.setUpdatedAt(Instant.now());
                        stageRepository.save(downstream);
                        emitEvent(job, downstream.getName(), "QUEUED", 0, Map.of("reason", "downstream-invalidated"));
                    });
        }
        runStagesFrom(job, stageIndex);
        return ResponseEntity.ok(jobResponse(job));
    }

    @PostMapping("/jobs/{jobId}/stages")
    public ResponseEntity<?> createStage(@PathVariable UUID jobId, @RequestBody(required = false) Map<String, Object> request) {
        var jobResult = jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID);
        if (jobResult.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        if (request == null || request.get("name") == null || request.get("status") == null) {
            return badRequest("name and status are required.");
        }
        JsonNode requestNode = objectMapper.valueToTree(request);
        JsonNode output = requestNode.get("output");
        if (output != null && containsCredentialKey(output)) {
            return badRequest("Credentials and provider secrets must not be persisted.");
        }
        Instant now = Instant.now();
        AiReelStageEntity stage = new AiReelStageEntity();
        stage.setId(UUID.randomUUID());
        stage.setJobId(jobId);
        stage.setTenantId(DEFAULT_TENANT_ID);
        stage.setName(String.valueOf(request.get("name")));
        stage.setStatus(String.valueOf(request.get("status")));
        stage.setOutputJson(output == null ? null : jsonText(output));
        stage.setAttempt(1);
        stage.setProgress("COMPLETED".equalsIgnoreCase(String.valueOf(request.get("status"))) ? 100 : 0);
        stage.setRetryable(true);
        stage.setCreatedAt(now);
        stage.setUpdatedAt(now);
        stageRepository.save(stage);
        return ResponseEntity.ok(stageResponse(stage));
    }

    @GetMapping("/jobs/{jobId}/stages")
    public ResponseEntity<?> listStages(@PathVariable UUID jobId) {
        if (jobRepository.findByIdAndTenantId(jobId, DEFAULT_TENANT_ID).isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "AI Reel job was not found."));
        }
        return ResponseEntity.ok(stageRepository.findByJobIdAndTenantIdOrderByCreatedAtAsc(jobId, DEFAULT_TENANT_ID)
                .stream().map(this::stageResponse).toList());
    }

    private ResponseEntity<?> validateBrandKit(UUID accountId, String brandKitId) {
        if (brandKitId == null || brandKitId.isBlank()) {
            return null;
        }
        var brandKitResult = brandKitRepository.findByIdAndTenantId(brandKitId, DEFAULT_TENANT_ID);
        if (brandKitResult.isEmpty()) {
            return badRequest("The Brand Kit is not valid for tenant 1.");
        }
        BrandKitEntity brandKit = brandKitResult.get();
        if (brandKit.getInstagramAccountId() != null && !brandKit.getInstagramAccountId().equals(accountId)) {
            return badRequest("The Brand Kit is not compatible with the selected Instagram account.");
        }
        return null;
    }

    private Map<String, Object> projectResponse(AiReelProjectEntity project) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("id", project.getId());
        response.put("name", project.getName());
        response.put("version", project.getVersion());
        response.put("state", readJsonObject(project.getStateJson()));
        response.put("instagramAccountId", project.getInstagramAccountId());
        response.put("brandKitId", project.getBrandKitId());
        response.put("createdAt", project.getCreatedAt());
        response.put("updatedAt", project.getUpdatedAt());
        return response;
    }

    private Map<String, Object> snapshotResponse(AiReelSnapshotEntity snapshot) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("id", snapshot.getId());
        response.put("projectId", snapshot.getProjectId());
        response.put("projectVersion", snapshot.getProjectVersion());
        response.put("approval", readJsonObject(snapshot.getApprovalJson()));
        response.put("createdAt", snapshot.getCreatedAt());
        return response;
    }

    private Map<String, Object> jobResponse(AiReelJobEntity job) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("id", job.getId());
        response.put("projectId", job.getProjectId());
        response.put("status", job.getStatus());
        response.put("resumable", Boolean.TRUE.equals(job.getResumable()));
        response.put("instagramAccountId", job.getInstagramAccountId());
        response.put("brandKitId", job.getBrandKitId());
        response.put("createdAt", job.getCreatedAt());
        response.put("updatedAt", job.getUpdatedAt());
        return response;
    }

    private Map<String, Object> stageResponse(AiReelStageEntity stage) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("id", stage.getId());
        response.put("jobId", stage.getJobId());
        response.put("name", stage.getName());
        response.put("status", stage.getStatus());
        response.put("output", stage.getOutputJson() == null ? null : readJsonObject(stage.getOutputJson()));
        response.put("attempt", stage.getAttempt());
        response.put("progress", stage.getProgress());
        response.put("redactedError", stage.getRedactedError());
        response.put("retryable", stage.getRetryable());
        response.put("createdAt", stage.getCreatedAt());
        response.put("updatedAt", stage.getUpdatedAt());
        return response;
    }

    private void initializeStages(AiReelJobEntity job) {
        Instant now = Instant.now();
        for (String name : ORCHESTRATION_STAGES) {
            AiReelStageEntity stage = new AiReelStageEntity();
            stage.setId(UUID.randomUUID());
            stage.setJobId(job.getId());
            stage.setTenantId(DEFAULT_TENANT_ID);
            stage.setName(name);
            stage.setStatus("QUEUED");
            stage.setAttempt(1);
            stage.setProgress(0);
            stage.setRetryable(true);
            stage.setCreatedAt(now);
            stage.setUpdatedAt(now);
            stageRepository.save(stage);
        }
    }

    private void runStages(AiReelJobEntity job, String failStage) {
        runStagesFrom(job, 0, failStage);
    }

    private void runStagesFrom(AiReelJobEntity job, int startIndex) {
        runStagesFrom(job, startIndex, null);
    }

    private void runStagesFrom(AiReelJobEntity job, int startIndex, String failStage) {
        for (int i = startIndex; i < ORCHESTRATION_STAGES.size(); i++) {
            var persistedJob = jobRepository.findByIdAndTenantId(job.getId(), DEFAULT_TENANT_ID);
            if (persistedJob.isEmpty() || "CANCELLED".equals(persistedJob.get().getStatus())) {
                return;
            }
            String name = ORCHESTRATION_STAGES.get(i);
            AiReelStageEntity stage = stageRepository
                    .findByJobIdAndTenantIdAndName(job.getId(), DEFAULT_TENANT_ID, name).orElseThrow();
            if ("COMPLETED".equals(stage.getStatus()) && i < startIndex) {
                continue;
            }
            stage.setStatus("RUNNING");
            stage.setProgress(50);
            stage.setUpdatedAt(Instant.now());
            stageRepository.save(stage);
            emitEvent(job, name, "RUNNING", 50, null);

            persistedJob = jobRepository.findByIdAndTenantId(job.getId(), DEFAULT_TENANT_ID);
            if (persistedJob.isEmpty() || "CANCELLED".equals(persistedJob.get().getStatus())) {
                return;
            }

            if (name.equals(failStage)) {
                stage.setStatus("FAILED");
                stage.setProgress(0);
                stage.setRedactedError("Stage execution failed and is available for manual retry.");
                stage.setRetryable(true);
                stage.setUpdatedAt(Instant.now());
                stageRepository.save(stage);
                emitEvent(job, name, "FAILED", 0, Map.of("retryable", true));
                job.setStatus("PARTIAL_FAILED");
                job.setUpdatedAt(Instant.now());
                jobRepository.save(job);
                emitEvent(job, null, "PARTIAL_FAILED", 0, null);
                return;
            }
            stage.setStatus("COMPLETED");
            stage.setProgress(100);
            stage.setRedactedError(null);
            stage.setUpdatedAt(Instant.now());
            stageRepository.save(stage);
            emitEvent(job, name, "COMPLETED", 100, null);
        }
        var persistedJob = jobRepository.findByIdAndTenantId(job.getId(), DEFAULT_TENANT_ID);
        if (persistedJob.isEmpty() || "CANCELLED".equals(persistedJob.get().getStatus())) {
            return;
        }
        job.setStatus("COMPLETED");
        job.setUpdatedAt(Instant.now());
        jobRepository.save(job);
        emitEvent(job, null, "COMPLETED", 100, null);
    }

    private ResponseEntity<?> validateApproval(AiReelProjectEntity project, JsonNode approval) {
        if (approval == null || !approval.isObject()
                || !approval.path("approved").isBoolean() || !approval.path("approved").booleanValue()
                || !approval.path("storyboardVersion").isIntegralNumber()
                || approval.path("storyboardVersion").intValue() != 1
                || !approval.path("storyboard").isObject()
                || !approval.path("storyboardFingerprint").isTextual()) {
            return badRequest("A valid approved storyboard snapshot is required.");
        }
        JsonNode projectState = readJson(project.getStateJson());
        JsonNode projectStoryboard = projectState.path("storyboard");
        if (!projectStoryboard.isObject()) {
            return badRequest("The project state does not contain a valid storyboard.");
        }
        String projectFingerprint = storyboardFingerprint(projectStoryboard);
        String approvalFingerprint = storyboardFingerprint(approval.path("storyboard"));
        if (projectFingerprint == null || approvalFingerprint == null
                || !approval.path("storyboardFingerprint").textValue().equals(projectFingerprint)
                || !approval.path("storyboardFingerprint").textValue().equals(approvalFingerprint)) {
            return badRequest("The approval storyboard or fingerprint does not match the project.");
        }
        return null;
    }

    private String storyboardFingerprint(JsonNode storyboard) {
        if (storyboard == null || !storyboard.isObject()
                || !storyboard.path("hook").isTextual()
                || !storyboard.path("estimatedDurationSeconds").isNumber()
                || !storyboard.path("scenes").isArray()
                || storyboard.path("scenes").isEmpty()) {
            return null;
        }
        Map<String, Object> canonical = new LinkedHashMap<>();
        canonical.put("hook", storyboard.path("hook").textValue());
        canonical.put("estimatedDurationSeconds", numberValue(storyboard.path("estimatedDurationSeconds")));
        List<Map<String, Object>> scenes = new java.util.ArrayList<>();
        for (JsonNode scene : storyboard.path("scenes")) {
            if (!scene.isObject() || !scene.path("narration").isTextual()
                    || !scene.path("visualPrompt").isTextual()) {
                return null;
            }
            Map<String, Object> canonicalScene = new LinkedHashMap<>();
            canonicalScene.put("narration", scene.path("narration").textValue());
            canonicalScene.put("visualPrompt", scene.path("visualPrompt").textValue());
            JsonNode duration = scene.path("durationSeconds");
            canonicalScene.put("durationSeconds", duration.isNumber() ? numberValue(duration) : null);
            scenes.add(canonicalScene);
        }
        canonical.put("scenes", scenes);
        try {
            return objectMapper.writeValueAsString(canonical);
        } catch (JsonProcessingException ex) {
            return null;
        }
    }

    private Object numberValue(JsonNode node) {
        if (node.isIntegralNumber()) return node.longValue();
        return node.doubleValue();
    }

    private void emitEvent(AiReelJobEntity job, String stage, String state, int progress, Map<String, Object> payload) {
        AiReelProgressEventEntity event = new AiReelProgressEventEntity();
        event.setId(UUID.randomUUID());
        event.setJobId(job.getId());
        event.setTenantId(DEFAULT_TENANT_ID);
        event.setSequence(progressEventRepository
                .findByJobIdAndTenantIdOrderBySequenceAsc(job.getId(), DEFAULT_TENANT_ID).size() + 1);
        event.setStageName(stage);
        event.setState(state);
        event.setProgress(progress);
        event.setPayloadJson(payload == null ? null : jsonText(objectMapper.valueToTree(payload)));
        event.setCreatedAt(Instant.now());
        progressEventRepository.save(event);
    }

    private Map<String, Object> eventResponse(AiReelProgressEventEntity event) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("sequence", event.getSequence());
        response.put("stage", event.getStageName());
        response.put("state", event.getState());
        response.put("progress", event.getProgress());
        response.put("payload", event.getPayloadJson() == null ? null : readJsonObject(event.getPayloadJson()));
        response.put("createdAt", event.getCreatedAt());
        return response;
    }

    private String normalizeStageName(String stageName) {
        if (stageName == null) return "";
        String normalized = stageName.trim().toLowerCase(Locale.ROOT).replace('_', '-').replace(' ', '-');
        if ("storyboard-finalization".equals(normalized) || "storyboardfinalization".equals(normalized)) {
            return "finalization";
        }
        if ("export-validation".equals(normalized) || "exportvalidation".equals(normalized)) {
            return "export-validation";
        }
        return normalized;
    }

    private boolean containsCredentialKey(JsonNode node) {
        if (node == null) return false;
        if (node.isObject()) {
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext()) {
                var field = fields.next();
                String key = field.getKey().toLowerCase(Locale.ROOT);
                String normalizedKey = key.replaceAll("[^a-z0-9]", "");
                if (normalizedKey.contains("password") || normalizedKey.contains("secret")
                        || normalizedKey.contains("credential") || normalizedKey.contains("token")
                        || normalizedKey.contains("apikey") || normalizedKey.contains("accesskey")
                        || normalizedKey.contains("privatekey")) {
                    return true;
                }
                if (containsCredentialKey(field.getValue())) return true;
            }
        } else if (node.isArray()) {
            for (JsonNode child : node) {
                if (containsCredentialKey(child)) return true;
            }
        }
        return false;
    }

    private JsonNode readJson(String json) {
        try {
            return objectMapper.readTree(json);
        } catch (JsonProcessingException ex) {
            return objectMapper.createObjectNode();
        }
    }

    private Object readJsonObject(String json) {
        JsonNode node = readJson(json);
        if (node.isObject()) {
            return objectMapper.convertValue(node, Map.class);
        }
        if (node.isArray()) {
            return objectMapper.convertValue(node, List.class);
        }
        return node.asText();
    }

    private String jsonText(JsonNode node) {
        try {
            return objectMapper.writeValueAsString(node);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("State must be valid JSON.", ex);
        }
    }

    private String text(JsonNode request, String field) {
        JsonNode node = request.get(field);
        return node == null || node.isNull() ? null : node.textValue();
    }

    private UUID parseUuid(String value) {
        try {
            return value == null ? null : UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private ResponseEntity<?> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", message));
    }
}
