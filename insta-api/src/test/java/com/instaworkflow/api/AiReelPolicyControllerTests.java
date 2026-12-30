package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.AiReelJobRepository;
import com.instaworkflow.api.repository.AiReelPolicyResultRepository;
import com.instaworkflow.api.repository.AiReelProjectRepository;
import com.instaworkflow.api.repository.AiReelSnapshotRepository;
import com.instaworkflow.api.repository.AiReelStageRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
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
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class AiReelPolicyControllerTests {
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
    private AiReelPolicyResultRepository policyResultRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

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
        clean();
        mvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    @AfterEach
    void tearDown() {
        clean();
    }

    private void clean() {
        policyResultRepository.deleteAll();
        stageRepository.deleteAll();
        jobRepository.deleteAll();
        snapshotRepository.deleteAll();
        projectRepository.deleteAll();
        reelJobRepository.deleteAll();
        brandKitRepository.deleteAll();
        accountRepository.deleteAll();
    }

    @Test
    void passingPolicyAllowsPreAssetComposeAndQueueHandoff() throws Exception {
        InstagramAccount account = saveAccount("@policy-pass", InstagramAccountStoredStatus.ACTIVE, null);
        BrandKitEntity kit = saveBrandKit("kit-policy-pass", account.getId());

        Map<String, Object> state = validState(
                Map.of("narration", "disabled", "musicTrackId", "local-licensed-1"),
                Map.of("moderationStatus", "PASS", "consentStatus", "PASS"));
        String projectId = createAndApproveProject("Policy Pass Reel", state);
        String jobId = createJob(projectId, account.getId(), kit.getId());

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/policy/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phase":"PRE_EXPORT"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PASS"))
                .andExpect(jsonPath("$.code").value("POLICY_OK"))
                .andExpect(jsonPath("$.blocked").value(false))
                .andExpect(jsonPath("$.checks.length()").value(5));

        when(reelRenderingService.renderReel(any(), anyString(), anyString(), anyString(),
                anyString(), anyLong(), anyString())).thenReturn(mockArtifacts());

        MvcResult composed = mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isOk())
                .andReturn();
        String reelJobId = objectMapper.readTree(composed.getResponse().getContentAsString()).get("reelJobId").textValue();

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/queue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "instagramAccountId", account.getId().toString(),
                                "brandKitId", kit.getId()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.queued").value(true));

        assertThat(reelJobRepository.findById(UUID.fromString(reelJobId)).orElseThrow().getStatus())
                .isEqualTo(JobStatus.APPROVED);
        assertThat(policyResultRepository.findByJobIdAndTenantIdOrderByCreatedAtAsc(UUID.fromString(jobId), 1L))
                .hasSize(15);
    }

    @Test
    void moderationFailureBlocksStartAndComposeWithoutRendering() throws Exception {
        Map<String, Object> state = validState(
                Map.of("narration", "disabled", "musicTrackId", "none"),
                Map.of("moderationStatus", "FAIL"));
        String projectId = createAndApproveProject("Policy Fail Reel", state);
        String jobId = createJob(projectId, null, null);

        MvcResult startBlocked = mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/start"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.status").value("FAIL"))
                .andExpect(jsonPath("$.code").value("POLICY_BLOCKED"))
                .andExpect(jsonPath("$.blocked").value(true))
                .andReturn();
        assertThat(startBlocked.getResponse().getContentAsString()).contains("MODERATION_REJECTED");

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("POLICY_BLOCKED"));

        verifyNoInteractions(reelRenderingService);

        MvcResult jobSnapshot = mvc.perform(get("/api/v1/ai-reels/jobs/" + jobId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode jobJson = objectMapper.readTree(jobSnapshot.getResponse().getContentAsString());
        assertThat(jobJson.get("status").textValue()).isEqualTo("POLICY_BLOCKED");
        assertThat(jobJson.get("policy").get("code").textValue()).isEqualTo("POLICY_BLOCKED");
    }

    @Test
    void inconclusiveChecksReturnPolicyReviewRequiredAndBlockExport() throws Exception {
        Map<String, Object> state = validState(
                Map.of("narration", "disabled", "musicTrackId", "none"),
                Map.of("moderationStatus", "INCONCLUSIVE"));
        String projectId = createAndApproveProject("Policy Review Reel", state);
        String jobId = createJob(projectId, null, null);

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.status").value("INCONCLUSIVE"))
                .andExpect(jsonPath("$.code").value("POLICY_REVIEW_REQUIRED"))
                .andExpect(jsonPath("$.blocked").value(true));

        verifyNoInteractions(reelRenderingService);

        mvc.perform(get("/api/v1/ai-reels/jobs/" + jobId + "/policy"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("POLICY_REVIEW_REQUIRED"))
                .andExpect(jsonPath("$.blocked").value(true));
    }

    @Test
    void missingInvalidAndInconclusiveMusicLicensesAreBlocked() throws Exception {
        mvc.perform(get("/api/v1/ai-reels/media/music").param("trackId", "local-missing-license-1"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("MUSIC_LICENSE_INVALID"));

        mvc.perform(get("/api/v1/ai-reels/media/music").param("trackId", "local-invalid-license-1"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("MUSIC_LICENSE_INVALID"));

        mvc.perform(get("/api/v1/ai-reels/media/music").param("trackId", "local-inconclusive-license-1"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("POLICY_REVIEW_REQUIRED"));

        Map<String, Object> state = validState(
                Map.of("narration", "disabled", "musicTrackId", "local-missing-license-1"),
                Map.of());
        String projectId = createAndApproveProject("Unlicensed Music Reel", state);
        String jobId = createJob(projectId, null, null);

        MvcResult result = mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("POLICY_BLOCKED"))
                .andReturn();
        assertThat(result.getResponse().getContentAsString()).contains("MUSIC_LICENSE_INVALID");
        verifyNoInteractions(reelRenderingService);
    }

    @Test
    void redactsSecretsInPolicyRemediationAndBlocksConsentGaps() throws Exception {
        Map<String, Object> state = validState(
                Map.of("narration", "disabled", "musicTrackId", "track?access_token=supersecret123"),
                Map.of("requiresConsent", true));
        String projectId = createAndApproveProject("Consent And Redaction Reel", state);
        String jobId = createJob(projectId, null, null);

        MvcResult result = mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isUnprocessableEntity())
                .andReturn();
        String body = result.getResponse().getContentAsString();
        assertThat(body).contains("CONSENT_MISSING");
        assertThat(body).contains("MUSIC_TRACK_UNAVAILABLE");
        assertThat(body).doesNotContain("supersecret123");
        assertThat(body).contains("[REDACTED]");
        verifyNoInteractions(reelRenderingService);
    }

    @Test
    void queueHandoffBlocksDisconnectedExpiredAndIncompatibleBrandKitAccounts() throws Exception {
        InstagramAccount activeA = saveAccount("@active-a", InstagramAccountStoredStatus.ACTIVE, null);
        InstagramAccount disconnected = saveAccount("@disconnected", InstagramAccountStoredStatus.DISCONNECTED, null);
        InstagramAccount expired = saveAccount("@expired", InstagramAccountStoredStatus.ACTIVE,
                Instant.now().minus(1, ChronoUnit.DAYS));
        BrandKitEntity kitLinkedToA = saveBrandKit("kit-linked-a", activeA.getId());

        String projectId = createAndApproveProject("Queue Isolation Reel", validState(
                Map.of("narration", "disabled", "musicTrackId", "none"), Map.of()));
        String jobId = createJob(projectId, null, null);

        when(reelRenderingService.renderReel(any(), anyString(), anyString(), anyString(),
                any(), anyLong(), anyString())).thenReturn(mockArtifacts());
        MvcResult composed = mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/compose"))
                .andExpect(status().isOk())
                .andReturn();
        UUID reelJobId = UUID.fromString(
                objectMapper.readTree(composed.getResponse().getContentAsString()).get("reelJobId").textValue());

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/queue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "instagramAccountId", disconnected.getId().toString()))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.checks[?(@.area=='account')].code").value("ACCOUNT_DISCONNECTED"));

        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/queue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "instagramAccountId", expired.getId().toString()))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.checks[?(@.area=='account')].code").value("ACCOUNT_TOKEN_EXPIRED"));

        InstagramAccount activeB = saveAccount("@active-b", InstagramAccountStoredStatus.ACTIVE, null);
        mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/queue")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "instagramAccountId", activeB.getId().toString(),
                                "brandKitId", kitLinkedToA.getId()))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.checks[?(@.area=='brand_kit')].code").value("BRAND_KIT_INCOMPATIBLE"));

        assertThat(reelJobRepository.findById(reelJobId).orElseThrow().getStatus()).isEqualTo(JobStatus.COMPLETED);
    }

    @Test
    void remediatingBlockedProjectAllowsManualStageRetryAndHonorsTurkishLocale() throws Exception {
        Locale originalLocale = Locale.getDefault();
        try {
            Locale.setDefault(Locale.forLanguageTag("tr-TR"));
            Map<String, Object> blockedState = validState(
                    Map.of("narration", "disabled", "musicTrackId", "none"),
                    Map.of("moderationStatus", "inconclusive"));
            String projectId = createAndApproveProject("Retry After Remediation", blockedState);
            String jobId = createJob(projectId, null, null);

            mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/start"))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("POLICY_REVIEW_REQUIRED"));

            mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/stages/assets/retry"))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("POLICY_REVIEW_REQUIRED"));

            Map<String, Object> fixedState = validState(
                    Map.of("narration", "disabled", "musicTrackId", "none"),
                    Map.of("moderationStatus", "pass"));
            mvc.perform(put("/api/v1/ai-reels/projects/" + projectId)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("version", 1, "state", fixedState))))
                    .andExpect(status().isOk());

            mvc.perform(post("/api/v1/ai-reels/jobs/" + jobId + "/stages/assets/retry"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("COMPLETED"));
        } finally {
            Locale.setDefault(originalLocale);
        }
    }

    private Map<String, Object> validState(Map<String, Object> configuration, Map<String, Object> policy) {
        Map<String, Object> storyboard = Map.of(
                "hook", "Policy Hook",
                "estimatedDurationSeconds", 15,
                "scenes", List.of(
                        Map.of("id", "scene-1", "narration", "Scene one", "visualPrompt", "Card 1", "durationSeconds", 5),
                        Map.of("id", "scene-2", "narration", "Scene two", "visualPrompt", "Card 2", "durationSeconds", 5),
                        Map.of("id", "scene-3", "narration", "Scene three", "visualPrompt", "Card 3", "durationSeconds", 5)));
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("creationMode", "TOPIC_TO_REEL");
        state.put("source", "Go context educational Reel");
        state.put("configuration", configuration);
        state.put("policy", policy);
        state.put("storyboard", storyboard);
        return state;
    }

    private String createAndApproveProject(String name, Map<String, Object> state) throws Exception {
        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", name, "state", state))))
                .andExpect(status().isOk())
                .andReturn();
        String projectId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").textValue();
        String fingerprint = "{\"hook\":\"Policy Hook\",\"estimatedDurationSeconds\":15,\"scenes\":[{\"narration\":\"Scene one\",\"visualPrompt\":\"Card 1\",\"durationSeconds\":5},{\"narration\":\"Scene two\",\"visualPrompt\":\"Card 2\",\"durationSeconds\":5},{\"narration\":\"Scene three\",\"visualPrompt\":\"Card 3\",\"durationSeconds\":5}]}";
        Map<String, Object> approval = new LinkedHashMap<>();
        approval.put("approved", true);
        approval.put("storyboardVersion", 1);
        approval.put("storyboard", state.get("storyboard"));
        approval.put("storyboardFingerprint", fingerprint);
        mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/snapshots")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approval", approval))))
                .andExpect(status().isOk());
        return projectId;
    }

    private String createJob(String projectId, UUID accountId, String brandKitId) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        if (accountId != null) {
            body.put("instagramAccountId", accountId.toString());
        }
        if (brandKitId != null) {
            body.put("brandKitId", brandKitId);
        }
        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects/" + projectId + "/jobs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(created.getResponse().getContentAsString()).get("id").textValue();
    }

    private InstagramAccount saveAccount(String handle, InstagramAccountStoredStatus status, Instant expiresAt) {
        UUID id = UUID.randomUUID();
        InstagramAccount account = new InstagramAccount();
        account.setId(id);
        account.setTenantId(1L);
        account.setIgUserId("ig-" + id);
        account.setHandle(handle);
        account.setDisplayName(handle);
        account.setStatus(status);
        account.setTokenExpiresAt(expiresAt);
        Instant now = Instant.now();
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        return accountRepository.save(account);
    }

    private BrandKitEntity saveBrandKit(String id, UUID accountId) {
        BrandKitEntity kit = new BrandKitEntity();
        kit.setId(id);
        kit.setTenantId(1L);
        kit.setInstagramAccountId(accountId);
        kit.setName("Policy Kit");
        kit.setHandle("@policy");
        kit.setInitials("PK");
        kit.setAccent("#00add8");
        kit.setSecondaryAccent("#34d399");
        kit.setBgHex("#05070c");
        kit.setSurfaceHex("#111827");
        kit.setBgStyle("grid");
        kit.setFontPair("default");
        kit.setCtaFooter("");
        kit.setDefault(false);
        Instant now = Instant.now();
        kit.setCreatedAt(now);
        kit.setUpdatedAt(now);
        return brandKitRepository.save(kit);
    }

    private ReelRenderingService.ReelRenderArtifacts mockArtifacts() {
        return new ReelRenderingService.ReelRenderArtifacts(
                "https://example.com/policy-pass.mp4",
                null,
                15,
                1024,
                "none",
                null,
                100,
                "{}");
    }
}
