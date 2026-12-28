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
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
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

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        stageRepository.deleteAll();
        jobRepository.deleteAll();
        snapshotRepository.deleteAll();
        projectRepository.deleteAll();
        accountRepository.deleteAll();
        mvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    @AfterEach
    void tearDown() {
        stageRepository.deleteAll();
        jobRepository.deleteAll();
        snapshotRepository.deleteAll();
        projectRepository.deleteAll();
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
                                {"name":"Approved Reel","state":{"creationMode":"SCRIPT_TO_REEL"}}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        String id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").textValue();

        mvc.perform(post("/api/v1/ai-reels/projects/" + id + "/snapshots")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"approval":{"approved":true,"storyboardVersion":1}}
                                """))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/ai-reels/projects/" + id + "/snapshots"))
                .andExpect(status().isOk());
    }

    @Test
    void queueHandoffRequiresValidTenantAccountAndPreviewNeedsNoAccount() throws Exception {
        MvcResult created = mvc.perform(post("/api/v1/ai-reels/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Queue Reel","state":{"creationMode":"TOPIC_TO_REEL"}}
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
}
