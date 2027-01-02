package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.autoqueue.RotationEntry;
import com.instaworkflow.api.dto.autoqueue.UpsertAutoQueueScheduleRequest;
import com.instaworkflow.api.entity.AutoQueueSchedule;
import com.instaworkflow.api.entity.AutoQueueSlot;
import com.instaworkflow.api.entity.AutoQueueTopic;
import com.instaworkflow.api.entity.AutoQueueTopicSource;
import com.instaworkflow.api.entity.AutoQueueTopicStatus;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.repository.AutoQueueScheduleRepository;
import com.instaworkflow.api.repository.AutoQueueSlotRepository;
import com.instaworkflow.api.repository.AutoQueueTopicRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.service.AutoQueueService;
import com.instaworkflow.api.service.AutoQueueTopicInventionService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.NotificationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "instagram.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "instagram.encryption.key-version=1",
        "threads.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "threads.encryption.key-version=1",
        "app.auto-queue.inter-job-delay-ms=0"
})
class AutoQueueThreadsCrossPostWebAppTests {

    @Autowired
    private WebApplicationContext webApplicationContext;
    @Autowired
    private AutoQueueScheduleRepository scheduleRepository;
    @Autowired
    private AutoQueueSlotRepository slotRepository;
    @Autowired
    private AutoQueueTopicRepository topicRepository;
    @Autowired
    private InstagramAccountRepository igAccountRepository;
    @Autowired
    private ThreadsAccountRepository threadsAccountRepository;
    @Autowired
    private BrandKitRepository brandKitRepository;
    @Autowired
    private JobRepository jobRepository;

    private MockMvc mockMvc;
    private InstagramAccount igAccount;
    private ThreadsAccount threadsAccount;
    private ThreadsAccount kitThreadsAccount;
    private BrandKitEntity brandKit;

    @BeforeEach
    void setUp() {
        slotRepository.deleteAll();
        topicRepository.deleteAll();
        scheduleRepository.deleteAll();
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        igAccountRepository.deleteAll();
        threadsAccountRepository.deleteAll();

        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
        Instant now = Instant.parse("2027-01-01T10:00:00Z");

        igAccount = new InstagramAccount();
        igAccount.setId(UUID.randomUUID());
        igAccount.setTenantId(1L);
        igAccount.setIgUserId("ig-xp-" + UUID.randomUUID());
        igAccount.setHandle("@ig_crosspost");
        igAccount.setStatus(InstagramAccountStoredStatus.ACTIVE);
        igAccount.setCreatedAt(now);
        igAccount.setUpdatedAt(now);
        igAccount = igAccountRepository.saveAndFlush(igAccount);

        threadsAccount = new ThreadsAccount();
        threadsAccount.setId(UUID.randomUUID());
        threadsAccount.setTenantId(1L);
        threadsAccount.setThreadsUserId("th-xp-" + UUID.randomUUID());
        threadsAccount.setHandle("@th_crosspost");
        threadsAccount.setStatus(InstagramAccountStoredStatus.ACTIVE);
        threadsAccount.setCreatedAt(now);
        threadsAccount.setUpdatedAt(now);
        threadsAccount = threadsAccountRepository.saveAndFlush(threadsAccount);

        kitThreadsAccount = new ThreadsAccount();
        kitThreadsAccount.setId(UUID.randomUUID());
        kitThreadsAccount.setTenantId(1L);
        kitThreadsAccount.setThreadsUserId("th-kit-" + UUID.randomUUID());
        kitThreadsAccount.setHandle("@th_kit_default");
        kitThreadsAccount.setStatus(InstagramAccountStoredStatus.ACTIVE);
        kitThreadsAccount.setCreatedAt(now);
        kitThreadsAccount.setUpdatedAt(now);
        kitThreadsAccount = threadsAccountRepository.saveAndFlush(kitThreadsAccount);

        brandKit = new BrandKitEntity();
        brandKit.setId("kit-xp-1");
        brandKit.setTenantId(1L);
        brandKit.setName("Crosspost Kit");
        brandKit.setHandle("@ig_crosspost");
        brandKit.setInitials("CK");
        brandKit.setInstagramAccountId(igAccount.getId());
        brandKit.setThreadsAccountId(kitThreadsAccount.getId());
        brandKit.setAccent("#00ADD8");
        brandKit.setSecondaryAccent("#00FFAA");
        brandKit.setBgHex("#0A0F1A");
        brandKit.setSurfaceHex("#112233");
        brandKit.setBgStyle("grid");
        brandKit.setFontPair("grotesk-mono");
        brandKit.setThemePreset("obsidian-bento");
        brandKit.setCtaFooter("Save Post");
        brandKit.setCreatedAt(now);
        brandKit.setUpdatedAt(now);
        brandKit = brandKitRepository.saveAndFlush(brandKit);
    }

    @AfterEach
    void tearDown() {
        slotRepository.deleteAll();
        topicRepository.deleteAll();
        scheduleRepository.deleteAll();
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        igAccountRepository.deleteAll();
        threadsAccountRepository.deleteAll();
    }

    @Test
    void scheduleEndpointsValidateThreadsAccountAndBlockDeleteWhileReferenced() throws Exception {
        String missingThreadsId = UUID.randomUUID().toString();
        String badBody = """
                {
                  "enabled": true,
                  "timezone": "Asia/Kolkata",
                  "slotTimes": ["09:00"],
                  "generateAtTime": "20:00",
                  "rotation": [{"pillar": "Go Bites", "tone": "educational", "deckFormat": "TUTORIAL", "slideCount": 6}],
                  "autoCrossPostToThreads": true,
                  "threadsAccountId": "%s"
                }
                """.formatted(missingThreadsId);

        mockMvc.perform(put("/api/v1/auto-queue/schedules/{id}", igAccount.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(badBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Threads account '" + missingThreadsId + "' was not found."));

        String validBody = """
                {
                  "enabled": true,
                  "timezone": "Asia/Kolkata",
                  "slotTimes": ["09:00"],
                  "generateAtTime": "20:00",
                  "rotation": [{"pillar": "Go Bites", "tone": "educational", "deckFormat": "TUTORIAL", "slideCount": 6}],
                  "autoCrossPostToThreads": true,
                  "threadsAccountId": "%s"
                }
                """.formatted(threadsAccount.getId());

        mockMvc.perform(put("/api/v1/auto-queue/schedules/{id}", igAccount.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autoCrossPostToThreads").value(true))
                .andExpect(jsonPath("$.threadsAccountId").value(threadsAccount.getId().toString()));

        // Legacy partial PUT omitting both cross-post fields must preserve both values
        String legacyBody = """
                {
                  "enabled": true,
                  "timezone": "Asia/Kolkata",
                  "slotTimes": ["09:00", "18:00"],
                  "generateAtTime": "20:00",
                  "rotation": [{"pillar": "Go Bites", "tone": "educational", "deckFormat": "TUTORIAL", "slideCount": 6}]
                }
                """;

        mockMvc.perform(put("/api/v1/auto-queue/schedules/{id}", igAccount.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(legacyBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autoCrossPostToThreads").value(true))
                .andExpect(jsonPath("$.threadsAccountId").value(threadsAccount.getId().toString()));

        // Deleting referenced Threads account must return 409 Conflict
        mockMvc.perform(delete("/api/v1/threads-accounts/{id}", threadsAccount.getId()))
                .andExpect(status().isConflict());

        // Explicit autoCrossPostToThreads=true with threadsAccountId=null clears override
        String clearOverrideBody = """
                {
                  "enabled": true,
                  "timezone": "Asia/Kolkata",
                  "slotTimes": ["09:00"],
                  "generateAtTime": "20:00",
                  "rotation": [{"pillar": "Go Bites", "tone": "educational", "deckFormat": "TUTORIAL", "slideCount": 6}],
                  "autoCrossPostToThreads": true,
                  "threadsAccountId": null
                }
                """;

        mockMvc.perform(put("/api/v1/auto-queue/schedules/{id}", igAccount.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(clearOverrideBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autoCrossPostToThreads").value(true))
                .andExpect(jsonPath("$.threadsAccountId").doesNotExist());

        // Re-link then confirm disabling cross-post also clears threadsAccountId and unblocks deletion
        mockMvc.perform(put("/api/v1/auto-queue/schedules/{id}", igAccount.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isOk());

        // Disabling cross-post clears threadsAccountId and unblocks deletion
        String disableBody = """
                {
                  "enabled": true,
                  "timezone": "Asia/Kolkata",
                  "slotTimes": ["09:00"],
                  "generateAtTime": "20:00",
                  "rotation": [{"pillar": "Go Bites", "tone": "educational", "deckFormat": "TUTORIAL", "slideCount": 6}],
                  "autoCrossPostToThreads": false,
                  "threadsAccountId": "%s"
                }
                """.formatted(threadsAccount.getId());

        mockMvc.perform(put("/api/v1/auto-queue/schedules/{id}", igAccount.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(disableBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autoCrossPostToThreads").value(false))
                .andExpect(jsonPath("$.threadsAccountId").doesNotExist());

        mockMvc.perform(delete("/api/v1/threads-accounts/{id}", threadsAccount.getId()))
                .andExpect(status().isNoContent());
    }

    @Test
    void generatedJobsSnapshotCrossPostWithNullThreadsStatusAndFallbackToBrandKit() {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);
        GenerationService generationService = mock(GenerationService.class);
        when(generationService.processGeneration(any(GenerationRequest.class), eq(1L)))
                .thenAnswer(inv -> {
                    GenerationRequest req = inv.getArgument(0);
                    Job job = new Job(req.topic(), JobStatus.COMPLETED);
                    job.setTenantId(1L);
                    job.setInstagramAccountId(req.instagramAccountId());
                    job.setBrandKitId(req.brandKitId());
                    job.setMediaFormat("CAROUSEL");
                    job.setScheduledAt(Instant.parse(req.targetDate()));
                    return jobRepository.saveAndFlush(job);
                });

        AutoQueueService service = new AutoQueueService(
                scheduleRepository,
                topicRepository,
                slotRepository,
                igAccountRepository,
                brandKitRepository,
                jobRepository,
                threadsAccountRepository,
                generationService,
                mock(GitHubMetadataService.class),
                mock(AutoQueueTopicInventionService.class),
                mock(NotificationService.class),
                new InstagramProperties(),
                fixedClock,
                0L,
                Runnable::run);

        seedPendingTopic("Cross-post explicit override");
        service.upsertSchedule(
                igAccount.getId(),
                new UpsertAutoQueueScheduleRequest(
                        brandKit.getId(),
                        true,
                        "Asia/Kolkata",
                        List.of("09:00"),
                        "20:00",
                        List.of(new RotationEntry("Go Bites", "educational", "TUTORIAL", 6)),
                        0,
                        true,
                        threadsAccount.getId()));
        service.processDueSchedules();

        AutoQueueSlot firstSlot = slotRepository.findAll().get(0);
        Job firstJob = jobRepository.findById(firstSlot.getJobId()).orElseThrow();
        assertThat(firstJob.isPublishToThreads()).isTrue();
        assertThat(firstJob.getThreadsAccountId()).isEqualTo(threadsAccount.getId());
        assertThat(firstJob.getThreadsStatus()).isNull();

        // Fallback to BrandKit.threadsAccountId when schedule.threadsAccountId is null
        slotRepository.deleteAll();
        seedPendingTopic("Cross-post brand kit fallback");
        service.upsertSchedule(
                igAccount.getId(),
                new UpsertAutoQueueScheduleRequest(
                        brandKit.getId(),
                        true,
                        "Asia/Kolkata",
                        List.of("18:00"),
                        "20:00",
                        List.of(new RotationEntry("Go Bites", "educational", "TUTORIAL", 6)),
                        0,
                        true,
                        null));
        service.processDueSchedules();

        AutoQueueSlot secondSlot = slotRepository.findAll().get(0);
        Job secondJob = jobRepository.findById(secondSlot.getJobId()).orElseThrow();
        assertThat(secondJob.isPublishToThreads()).isTrue();
        assertThat(secondJob.getThreadsAccountId()).isEqualTo(kitThreadsAccount.getId());
        assertThat(secondJob.getThreadsStatus()).isNull();

        // Disabled cross-post leaves publishToThreads=false
        slotRepository.deleteAll();
        seedPendingTopic("Cross-post disabled");
        service.upsertSchedule(
                igAccount.getId(),
                new UpsertAutoQueueScheduleRequest(
                        brandKit.getId(),
                        true,
                        "Asia/Kolkata",
                        List.of("21:00"),
                        "20:00",
                        List.of(new RotationEntry("Go Bites", "educational", "TUTORIAL", 6)),
                        0,
                        false,
                        null));
        service.processDueSchedules();

        AutoQueueSlot thirdSlot = slotRepository.findAll().get(0);
        Job thirdJob = jobRepository.findById(thirdSlot.getJobId()).orElseThrow();
        assertThat(thirdJob.isPublishToThreads()).isFalse();
        assertThat(thirdJob.getThreadsAccountId()).isNull();
        assertThat(thirdJob.getThreadsStatus()).isNull();

        AutoQueueSchedule scheduleEntity = scheduleRepository
                .findByTenantIdAndInstagramAccountId(1L, igAccount.getId())
                .orElseThrow();
        assertThat(scheduleEntity.isAutoCrossPostToThreads()).isFalse();
        assertThat(scheduleEntity.getThreadsAccountId()).isNull();
    }

    private void seedPendingTopic(String topicText) {
        Instant now = Instant.parse("2027-01-01T10:00:00Z");
        AutoQueueTopic topic = new AutoQueueTopic();
        topic.setId(UUID.randomUUID());
        topic.setTenantId(1L);
        topic.setInstagramAccountId(igAccount.getId());
        topic.setTopic(topicText);
        topic.setPillar("Go Bites");
        topic.setTone("educational");
        topic.setDeckFormat("TUTORIAL");
        topic.setSlideCount(6);
        topic.setStatus(AutoQueueTopicStatus.PENDING);
        topic.setSortOrder(topicRepository.findMaxSortOrder(1L) + 1);
        topic.setSource(AutoQueueTopicSource.MANUAL);
        topic.setCreatedAt(now);
        topic.setUpdatedAt(now);
        topicRepository.saveAndFlush(topic);
    }
}
