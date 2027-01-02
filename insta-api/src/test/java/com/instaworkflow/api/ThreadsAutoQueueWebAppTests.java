package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.genai.errors.ApiException;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.entity.ThreadsAutoQueueSlot;
import com.instaworkflow.api.entity.ThreadsAutoQueueSlotState;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueScheduleRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueSlotRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueTopicRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "threads.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "threads.encryption.key-version=1",
        "threads.dry-run=true",
        "app.auto-queue.inter-job-delay-ms=0"
})
class ThreadsAutoQueueWebAppTests {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    private WebApplicationContext webApplicationContext;
    @Autowired
    private ThreadsAccountRepository accountRepository;
    @Autowired
    private ThreadsAutoQueueScheduleRepository scheduleRepository;
    @Autowired
    private ThreadsAutoQueueTopicRepository topicRepository;
    @Autowired
    private ThreadsAutoQueueSlotRepository slotRepository;
    @Autowired
    private JobRepository jobRepository;

    @MockitoBean
    private ChatModel chatModel;

    private MockMvc mockMvc;
    private ThreadsAccount account;

    @BeforeEach
    void setUp() {
        reset(chatModel);
        slotRepository.deleteAll();
        topicRepository.deleteAll();
        scheduleRepository.deleteAll();
        jobRepository.deleteAll();
        accountRepository.deleteAll();

        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();

        Instant now = Instant.now();
        account = new ThreadsAccount();
        account.setId(UUID.randomUUID());
        account.setTenantId(1L);
        account.setThreadsUserId("th-web-" + UUID.randomUUID());
        account.setHandle("@threads_web_test");
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        account.setCreatedAt(now);
        account.setUpdatedAt(now);
        account = accountRepository.saveAndFlush(account);
    }

    @AfterEach
    void tearDown() {
        slotRepository.deleteAll();
        topicRepository.deleteAll();
        scheduleRepository.deleteAll();
        jobRepository.deleteAll();
        accountRepository.deleteAll();
    }

    private static ChatResponse textResponse(String text) {
        return new ChatResponse(List.of(new Generation(new AssistantMessage(text))));
    }

    @Test
    void fullWebAppContext_exercisesAllThreadsAutoQueueEndpointsAndGuards() throws Exception {
        // 1. PUT/GET/PATCH schedule (non-IST timezone validates widened slot_label)
        mockMvc.perform(put("/api/v1/threads-auto-queue/schedules/" + account.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "enabled": false,
                                  "timezone": "America/New_York",
                                  "slotTimes": ["09:00"],
                                  "generateAtTime": "20:00",
                                  "styleRotation": ["TIP"]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timezone", is("America/New_York")))
                .andExpect(jsonPath("$.enabled", is(false)));

        mockMvc.perform(get("/api/v1/threads-auto-queue/schedules"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        mockMvc.perform(patch("/api/v1/threads-auto-queue/schedules/" + account.getId() + "/enabled")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled", is(true)));

        // 2. POST/GET/PATCH/DELETE topics
        MvcResult createTopicRes = mockMvc.perform(post("/api/v1/threads-auto-queue/topics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "threadsAccountId": "%s",
                                  "topics": [
                                    {"topic": "Use context timeouts", "pillar": "Go Bites", "tone": "punchy", "postStyle": "TIP"},
                                    {"topic": "Temp topic to delete", "pillar": "Go Bites", "tone": "punchy", "postStyle": "TIP"}
                                  ]
                                }
                                """.formatted(account.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$", hasSize(2)))
                .andReturn();

        JsonNode createdTopics = objectMapper.readTree(createTopicRes.getResponse().getContentAsString());
        String tempTopicId = createdTopics.get(1).get("id").asText();

        mockMvc.perform(get("/api/v1/threads-auto-queue/topics").param("postStyle", "TIP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));

        mockMvc.perform(patch("/api/v1/threads-auto-queue/topics/" + tempTopicId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pillar\":\"Backend\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pillar", is("Backend")));

        mockMvc.perform(delete("/api/v1/threads-auto-queue/topics/" + tempTopicId))
                .andExpect(status().isNoContent());

        // 3. POST /topics/invent returns 429 + Retry-After on Gemini quota exceeded
        when(chatModel.call(any(Prompt.class))).thenThrow(new RuntimeException("quota",
                new ApiException(429, "RESOURCE_EXHAUSTED",
                        "Quota exceeded for metric: requests, limit: 20, model: gemini-3.5-flash, retry. Please retry in 75s.")));

        mockMvc.perform(post("/api/v1/threads-auto-queue/topics/invent")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"postStyle":"TIP","pillar":"Go Bites","tone":"punchy","count":2}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "75"))
                .andExpect(jsonPath("$.code", is("AI_QUOTA_EXCEEDED")));

        // 4. trigger-next -> async worker saves THREADS_TEXT job -> GET /slots returns threadsText on job summary
        reset(chatModel);
        when(chatModel.call(any(Prompt.class))).thenReturn(textResponse("""
                {"text":"Always wrap http.Client with a Timeout.","hookAngle":"practical","suggestedStyle":"TIP"}
                """));

        String futureDate = LocalDate.now().plusDays(2).toString();
        MvcResult triggerRes = mockMvc.perform(post("/api/v1/threads-auto-queue/schedules/" + account.getId() + "/trigger-next")
                        .param("date", futureDate))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$", hasSize(1)))
                .andReturn();

        String slotId = objectMapper.readTree(triggerRes.getResponse().getContentAsString()).get(0).get("id").asText();

        // Wait briefly for the background worker to complete
        UUID slotUuid = UUID.fromString(slotId);
        ThreadsAutoQueueSlot finished = null;
        for (int i = 0; i < 40; i++) {
            finished = slotRepository.findById(slotUuid).orElse(null);
            if (finished != null && finished.getSlotState() == ThreadsAutoQueueSlotState.READY) {
                break;
            }
            Thread.sleep(50);
        }
        assertThat(finished).isNotNull();
        assertThat(finished.getSlotState()).isEqualTo(ThreadsAutoQueueSlotState.READY);
        assertThat(finished.getSlotLabel()).isEqualTo("09:00 America/New_York");
        UUID jobId = finished.getJobId();
        assertThat(jobId).isNotNull();

        mockMvc.perform(get("/api/v1/threads-auto-queue/slots")
                        .param("threadsAccountId", account.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slotState", is("READY")))
                .andExpect(jsonPath("$[0].job.mediaFormat", is("THREADS_TEXT")))
                .andExpect(jsonPath("$[0].job.publishToThreads", is(true)))
                .andExpect(jsonPath("$[0].job.threadsText", is("Always wrap http.Client with a Timeout.")));

        // 5. POST /carousels rejects THREADS_TEXT with 400 (never enters Playwright/rendering)
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"topic":"Test","pillar":"Go","tone":"educational","mediaFormat":"THREADS_TEXT"}
                                """))
                .andExpect(status().isBadRequest());

        // 6. POST /approve returns 400 on invalid threadsText instead of 500
        Job job = jobRepository.findById(jobId).orElseThrow();
        job.setThreadsText("x".repeat(501));
        jobRepository.saveAndFlush(job);
        mockMvc.perform(post("/api/v1/carousels/" + jobId + "/approve"))
                .andExpect(status().isBadRequest());

        job.setThreadsText("Always wrap http.Client with a Timeout.");
        jobRepository.saveAndFlush(job);

        // 7. Approve -> publish-now rejects THREADS_TEXT with 400 (must use publish-threads)
        mockMvc.perform(post("/api/v1/carousels/" + jobId + "/approve"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threadsStatus", is("PENDING")));

        mockMvc.perform(post("/api/v1/carousels/" + jobId + "/publish-now"))
                .andExpect(status().isBadRequest());

        // 8. Unapprove clears threadsStatus back to null, then DELETE job marks Threads slot SKIPPED / JOB_DELETED
        mockMvc.perform(post("/api/v1/carousels/" + jobId + "/unapprove"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("COMPLETED")));

        mockMvc.perform(delete("/api/v1/carousels/" + jobId))
                .andExpect(status().isNoContent());

        ThreadsAutoQueueSlot afterDelete = slotRepository.findById(slotUuid).orElseThrow();
        assertThat(afterDelete.getSlotState()).isEqualTo(ThreadsAutoQueueSlotState.SKIPPED);
        assertThat(afterDelete.getErrorCode()).isEqualTo("JOB_DELETED");
        assertThat(afterDelete.getJobId()).isNull();

        // 9. Slot regenerate, invent-and-generate, and skip endpoints respond cleanly
        mockMvc.perform(post("/api/v1/threads-auto-queue/slots/" + slotId + "/regenerate"))
                .andExpect(status().isAccepted());

        when(chatModel.call(any(Prompt.class))).thenReturn(textResponse("""
                {"topics":["Keep HTTP clients pooled"]}
                """));
        mockMvc.perform(post("/api/v1/threads-auto-queue/slots/" + slotId + "/invent-and-generate"))
                .andExpect(status().isAccepted());

        // Wait briefly for worker so skip doesn't race an APPROVED job (it stays COMPLETED)
        Thread.sleep(150);
        mockMvc.perform(post("/api/v1/threads-auto-queue/slots/" + slotId + "/skip"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slotState", is("SKIPPED")));

        // 10. BrandKit persists threadsAccountId and PATCH /threads-text validates 500-char limit
        String kitId = "kit-threads-" + UUID.randomUUID();
        mockMvc.perform(put("/api/v1/brand-kits/" + kitId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Threads Brand",
                                  "handle": "@threads_brand",
                                  "threadsAccountId": "%s"
                                }
                                """.formatted(account.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threadsAccountId", is(account.getId().toString())));

        mockMvc.perform(delete("/api/v1/brand-kits/" + kitId))
                .andExpect(status().isNoContent());

        Job draftJob = new Job("Editable draft", JobStatus.COMPLETED);
        draftJob.setTenantId(1L);
        draftJob.setThreadsAccountId(account.getId());
        draftJob.setMediaFormat("THREADS_TEXT");
        draftJob.setPublishToThreads(true);
        draftJob.setThreadsText("Initial draft");
        draftJob = jobRepository.saveAndFlush(draftJob);

        mockMvc.perform(patch("/api/v1/carousels/" + draftJob.getId() + "/threads-text")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"Updated short Threads draft.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.threadsText", is("Updated short Threads draft.")));

        mockMvc.perform(patch("/api/v1/carousels/" + draftJob.getId() + "/threads-text")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"" + "z".repeat(501) + "\"}"))
                .andExpect(status().isBadRequest());

        // queueOnly=true attaches Threads cross-post without running immediate publish
        mockMvc.perform(post("/api/v1/carousels/" + draftJob.getId() + "/publish-threads")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"Queued only draft.\",\"queueOnly\":true,\"markPending\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishToThreads", is(true)))
                .andExpect(jsonPath("$.threadsText", is("Queued only draft.")))
                .andExpect(jsonPath("$.threadsStatus").doesNotExist());

        draftJob.setThreadsStatus(com.instaworkflow.api.entity.ThreadsPublishStatus.PUBLISHED);
        jobRepository.saveAndFlush(draftJob);
        mockMvc.perform(patch("/api/v1/carousels/" + draftJob.getId() + "/threads-text")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"Should conflict.\"}"))
                .andExpect(status().isConflict());
    }
}
