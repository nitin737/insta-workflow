package com.instaworkflow.api.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.entity.AiReelJobEntity;
import com.instaworkflow.api.entity.AiReelProjectEntity;
import com.instaworkflow.api.entity.AiReelSnapshotEntity;
import com.instaworkflow.api.entity.AiReelStageEntity;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.repository.AiReelJobRepository;
import com.instaworkflow.api.repository.AiReelProjectRepository;
import com.instaworkflow.api.repository.AiReelSnapshotRepository;
import com.instaworkflow.api.repository.AiReelStageRepository;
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
    private final InstagramAccountRepository instagramAccountRepository;
    private final BrandKitRepository brandKitRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public AiReelController(AiReelProjectRepository projectRepository,
                             AiReelSnapshotRepository snapshotRepository,
                             AiReelJobRepository jobRepository,
                             AiReelStageRepository stageRepository,
                             InstagramAccountRepository instagramAccountRepository,
                             BrandKitRepository brandKitRepository) {
        this.projectRepository = projectRepository;
        this.snapshotRepository = snapshotRepository;
        this.jobRepository = jobRepository;
        this.stageRepository = stageRepository;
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
        AiReelProjectEntity project = projectResult.get();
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
        job.setInstagramAccountId(accountId);
        job.setBrandKitId(brandKitId);
        job.setCreatedAt(now);
        job.setUpdatedAt(now);
        jobRepository.save(job);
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
        response.put("createdAt", stage.getCreatedAt());
        response.put("updatedAt", stage.getUpdatedAt());
        return response;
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
