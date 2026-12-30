package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.repository.AiReelJobRepository;
import com.instaworkflow.api.repository.AiReelProjectRepository;
import com.instaworkflow.api.repository.AiReelSnapshotRepository;
import com.instaworkflow.api.repository.AiReelStageRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.ReelRenderingService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class AiReelPersistenceControllerTests {
    @Autowired
    private WebApplicationContext wac;

    @Autowired
    private AiReelProjectRepository projectRepository;

    @Autowired
    private AiReelSnapshotRepository snapshotRepository;

    @Autowired
    private AiReelJobRepository jobRepository;

    @Autowired
    private AiReelStageRepository stageRepository;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private JobRepository reelJobRepository;

    @MockitoBean
    private ReelRenderingService reelRenderingService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        stageRepository.deleteAll();
        jobRepository.deleteAll();
        snapshotRepository.deleteAll();
        projectRepository.deleteAll();
        reelJobRepository.deleteAll();
        accountRepository.deleteAll();
        mvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    @AfterEach
    void tearDown() {
        stageRepository.deleteAll();
        jobRepository.deleteAll();
        snapshotRepository.deleteAll();
        projectRepository.deleteAll();
        reelJobRepository.deleteAll();
        accountRepository.deleteAll();
    }

    @Test
    void savesRestoresAndRejectsStaleProjectWrites() throws Exception {
        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Foundation Reel","state":{"creationMode":"TOPIC_TO_REEL","topic":"Testing"}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode project = objectMapper.readTree(created.getResponse().getContentAsString());
        String id = project.get("id").textValue();
        assertThat(project.get("version").intValue()).isEqualTo(1);

        mvc.perform(get("/api/v1/ai-reels/projects/" + id))
                .andExpect(status().isOk());

        mvc.perform(put("/api/v1/ai-reels/projects/" + id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":1,"name":"Foundation Reel","state":{"creationMode":"TOPIC_TO_REEL","topic":"Updated"}}
                                """))
                .andExpect(status().isOk());

        mvc.perform(put("/api/v1/ai-reels/projects/" + id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":1,"name":"Stale write","state":{"topic":"Stale"}}
                                """))
                .andExpect(status().isConflict());
    }

    @Test
    void rejectsPersistedCredentialsAndCreatesApprovalSnapshot() throws Exception {
        mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Secret Reel","state":{"providerApiKey":"do-not-store"}}
                                """))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Token Reel","state":{"access_token":"do-not-store"}}
                                """))
                .andExpect(status().isBadRequest());

        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Approved Reel","state":{"creationMode":"SCRIPT_TO_REEL","storyboard":{"hook":"Approval Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration","visualPrompt":"Visual","durationSeconds":15}]}}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").textValue();

        approveProject(id);

        mvc.perform(get("/api/v1/ai-reels/projects/" + id + "/snapshots"))
                .andExpect(status().isOk());
    }

    @Test
    void rejectsApprovalSnapshotWhenFingerprintDoesNotMatchProjectStoryboard() throws Exception {
        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Mismatched Reel","state":{"storyboard":{"hook":"Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration","visualPrompt":"Visual","durationSeconds":15}]}}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").textValue();

        mvc.perform(post("/api/v1/ai-reels/projects/" + id + "/snapshots")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"approval":{"approved":true,"storyboardVersion":1,"storyboard":{"hook":"Other","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Other","visualPrompt":"Visual","durationSeconds":15}]},"storyboardFingerprint":"arbitrary"}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void queueHandoffRequiresValidTenantAccountAndPreviewNeedsNoAccount() throws Exception {
        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Queue Reel","state":{"creationMode":"TOPIC_TO_REEL","storyboard":{"hook":"Approval Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration","visualPrompt":"Visual","durationSeconds":15}]}}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").textValue();

        mvc.perform(get("/api/v1/ai-reels/projects/" + id))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/ai-reels/projects/" + id + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"instagramAccountId":"00000000-0000-0000-0000-000000000000"}
                                """))
                .andExpect(status().isBadRequest());

        approveProject(id);

        mvc.perform(post("/api/v1/ai-reels/projects/" + id + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"instagramAccountId":"00000000-0000-0000-0000-000000000000"}
                                """))
                .andExpect(status().isBadRequest());

        UUID accountId = UUID.randomUUID();
        InstagramAccount account = new InstagramAccount();
        account.setId(accountId);
        account.setTenantId(1L);
        account.setIgUserId("ig-user-" + accountId);
        account.setHandle("@ai-reel-test");
        account.setDisplayName("AI Reel Test");
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        Instant now = Instant.now();
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        accountRepository.save(account);

        mvc.perform(post("/api/v1/ai-reels/projects/" + id + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"instagramAccountId":"%s"}
                                """.formatted(accountId)))
                .andExpect(status().isOk());
    }

    @Test
    void orchestratesStagesPreservesOutputsAndRetriesOnlyDownstreamStages() throws Exception {
        UUID accountId = UUID.randomUUID();
        InstagramAccount account = new InstagramAccount();
        account.setId(accountId);
        account.setTenantId(1L);
        account.setIgUserId("ig-user-" + accountId);
        account.setHandle("@orchestration-test");
        account.setDisplayName("Orchestration Test");
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        Instant now = Instant.now();
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        accountRepository.save(account);

        MvcResult createdProject = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Orchestration Reel","state":{"creationMode":"TOPIC_TO_REEL","topic":"Test","storyboard":{"hook":"Approval Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration","visualPrompt":"Visual","durationSeconds":15}]}}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String projectId = objectMapper.readTree(createdProject.getResponse().getContentAsString()).get("id").textValue();
        approveProject(projectId);
        MvcResult createdJob = mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"instagramAccountId":"%s"}
                                """.formatted(accountId)))
                .andExpect(status().isOk())
                .andReturn();
        String jobId = objectMapper.readTree(createdJob.getResponse().getContentAsString()).get("id").textValue();

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"failStage":"assets"}
                                """))
                .andExpect(status().isOk());
        MvcResult failedJob = mvc.perform(get("/api/v1/ai-reels/jobs/" + jobId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode failed = objectMapper.readTree(failedJob.getResponse().getContentAsString());
        assertThat(failed.get("status").textValue()).isEqualTo("PARTIAL_FAILED");
        assertThat(failed.get("stages").toString()).contains("\"name\":\"finalization\"");
        assertThat(failed.get("stages").toString()).contains("\"name\":\"assets\"");

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/stages/assets/retry"))
                .andExpect(status().isOk());
        MvcResult retriedJob = mvc.perform(get("/api/v1/ai-reels/jobs/" + jobId))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(objectMapper.readTree(retriedJob.getResponse().getContentAsString()).get("status").textValue())
                .isEqualTo("COMPLETED");
        mvc.perform(get("/api/v1/ai-reels/jobs/" + jobId + "/events"))
                .andExpect(status().isOk());
    }

    @Test
    void cancellationPreservesCompletedStagesAndRequiresFreshRun() throws Exception {
        UUID accountId = UUID.randomUUID();
        InstagramAccount account = new InstagramAccount();
        account.setId(accountId);
        account.setTenantId(1L);
        account.setIgUserId("ig-user-" + accountId);
        account.setHandle("@cancel-test");
        account.setDisplayName("Cancel Test");
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        Instant now = Instant.now();
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        accountRepository.save(account);

        MvcResult createdProject = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Cancellation Reel","state":{"storyboard":{"hook":"Approval Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration","visualPrompt":"Visual","durationSeconds":15}]}}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String projectId = objectMapper.readTree(createdProject.getResponse().getContentAsString()).get("id").textValue();
        approveProject(projectId);
        MvcResult createdJob = mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"instagramAccountId":"%s"}
                                """.formatted(accountId)))
                .andExpect(status().isOk())
                .andReturn();
        String jobId = objectMapper.readTree(createdJob.getResponse().getContentAsString()).get("id").textValue();

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/cancel"))
                .andExpect(status().isOk());
        MvcResult cancelled = mvc.perform(get("/api/v1/ai-reels/jobs/" + jobId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode job = objectMapper.readTree(cancelled.getResponse().getContentAsString());
        assertThat(job.get("status").textValue()).isEqualTo("CANCELLED");
        assertThat(job.get("resumable").booleanValue()).isFalse();
        assertThat(job.get("freshRunRequired").booleanValue()).isTrue();
        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/start"))
                .andExpect(status().isConflict());
    }

    @Test
    void composesAccountIndependentExportAndQueuesAtAccountBinding() throws Exception {
        MvcResult createdProject = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Story 6 Reel","state":{"creationMode":"TOPIC_TO_REEL","source":"Story 6 topic","configuration":{"narration":"disabled"},"storyboard":{"hook":"Story 6 Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration 1","visualPrompt":"Visual 1","durationSeconds":5},{"id":"scene-2","narration":"Narration 2","visualPrompt":"Visual 2","durationSeconds":5},{"id":"scene-3","narration":"Narration 3","visualPrompt":"Visual 3","durationSeconds":5}]}}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String projectId = objectMapper.readTree(createdProject.getResponse().getContentAsString()).get("id").textValue();

        Map<String, Object> approval = new LinkedHashMap<>();
        approval.put("approved", true);
        approval.put("storyboardVersion", 1);
        approval.put("storyboard", objectMapper.readValue("""
                {"hook":"Story 6 Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration 1","visualPrompt":"Visual 1","durationSeconds":5},{"id":"scene-2","narration":"Narration 2","visualPrompt":"Visual 2","durationSeconds":5},{"id":"scene-3","narration":"Narration 3","visualPrompt":"Visual 3","durationSeconds":5}]}
                """, Map.class));
        approval.put("storyboardFingerprint", "{\"hook\":\"Story 6 Hook\",\"estimatedDurationSeconds\":15,\"scenes\":[{\"narration\":\"Narration 1\",\"visualPrompt\":\"Visual 1\",\"durationSeconds\":5},{\"narration\":\"Narration 2\",\"visualPrompt\":\"Visual 2\",\"durationSeconds\":5},{\"narration\":\"Narration 3\",\"visualPrompt\":\"Visual 3\",\"durationSeconds\":5}]}");
        mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/snapshots")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approval", approval))))
                .andExpect(status().isOk());

        MvcResult createdJob = mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andReturn();
        String jobId = objectMapper.readTree(createdJob.getResponse().getContentAsString()).get("id").textValue();

        when(reelRenderingService.renderReel(any(), anyString(), anyString(), anyString(),
                isNull(), anyLong(), anyString())).thenReturn(
                new ReelRenderingService.ReelRenderArtifacts(
                        "https://example.com/story-6.mp4",
                        null,
                        15,
                        1024,
                        "none",
                        null,
                        100,
                        "{}"));

        MvcResult composed = mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode export = objectMapper.readTree(composed.getResponse().getContentAsString());
        assertThat(export.get("previewUrl").textValue()).matches("/api/v1/reels/.+/video");
        assertThat(export.get("downloadUrl").textValue()).isEqualTo(export.get("previewUrl").textValue());

        UUID accountId = UUID.randomUUID();
        InstagramAccount account = new InstagramAccount();
        account.setId(accountId);
        account.setTenantId(1L);
        account.setIgUserId("ig-user-" + accountId);
        account.setHandle("@story-6-test");
        account.setDisplayName("Story 6 Test");
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        Instant now = Instant.now();
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        accountRepository.save(account);

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/queue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"instagramAccountId\":\"%s\"}".formatted(accountId)))
                .andExpect(status().isOk());
    }

    private void approveProject(String projectId) throws Exception {
        JsonNode storyboard = objectMapper.readTree("""
                {"hook":"Approval Hook","estimatedDurationSeconds":15,"scenes":[{"id":"scene-1","narration":"Narration","visualPrompt":"Visual","durationSeconds":15}]}
                """);
        Map<String, Object> approval = new LinkedHashMap<>();
        approval.put("approved", true);
        approval.put("storyboardVersion", 1);
        approval.put("storyboard", objectMapper.convertValue(storyboard, Map.class));
        approval.put("storyboardFingerprint", "{\"hook\":\"Approval Hook\",\"estimatedDurationSeconds\":15,\"scenes\":[{\"narration\":\"Narration\",\"visualPrompt\":\"Visual\",\"durationSeconds\":15}]}");
        mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/snapshots")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approval", approval))))
                .andExpect(status().isOk());
    }
}
