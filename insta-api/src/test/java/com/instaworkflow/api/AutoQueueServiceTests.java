package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.AutoQueueController;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.autoqueue.AutoQueueScheduleResponse;
import com.instaworkflow.api.dto.autoqueue.AutoQueueSlotResponse;
import com.instaworkflow.api.dto.autoqueue.CreateAutoQueueTopicsRequest;
import com.instaworkflow.api.dto.autoqueue.RotationEntry;
import com.instaworkflow.api.dto.autoqueue.UpsertAutoQueueScheduleRequest;
import com.instaworkflow.api.entity.AutoQueueSchedule;
import com.instaworkflow.api.entity.AutoQueueSlot;
import com.instaworkflow.api.entity.AutoQueueSlotState;
import com.instaworkflow.api.entity.AutoQueueSourceKind;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.AutoQueueScheduleRepository;
import com.instaworkflow.api.repository.AutoQueueSlotRepository;
import com.instaworkflow.api.repository.AutoQueueTopicRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.AiQuotaExceededException;
import com.instaworkflow.api.service.AutoQueueService;
import com.instaworkflow.api.service.AutoQueueTopicInventionService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramAccountService;
import com.instaworkflow.api.service.NotificationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "instagram.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "instagram.encryption.key-version=1"
})
class AutoQueueServiceTests {

    @Autowired
    private AutoQueueScheduleRepository scheduleRepository;
    @Autowired
    private AutoQueueTopicRepository topicRepository;
    @Autowired
    private AutoQueueSlotRepository slotRepository;
    @Autowired
    private InstagramAccountRepository accountRepository;
    @Autowired
    private BrandKitRepository brandKitRepository;
    @Autowired
    private JobRepository jobRepository;
    @Autowired
    private InstagramAccountService instagramAccountService;

    private InstagramAccount account;

    @BeforeEach
    void setUp() {
        slotRepository.deleteAll();
        topicRepository.deleteAll();
        scheduleRepository.deleteAll();
        jobRepository.deleteAll();
        accountRepository.deleteAll();

        Instant now = Instant.parse("2027-01-01T10:00:00Z");
        account = new InstagramAccount();
        account.setId(UUID.randomUUID());
        account.setTenantId(1L);
        account.setIgUserId("ig-aq-" + UUID.randomUUID());
        account.setHandle("@autoqueue_test");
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

    @Test
    void nightBeforeIstSchedulesTomorrowSlotsIdempotentlyWithMixedRotationAndAlertsOnEmptyBacklog() {
        // 2027-01-01T20:15:00+05:30 == 2027-01-01T14:45:00Z (restart catch-up after 20:00 IST)
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);

        GenerationService generationService = mock(GenerationService.class);
        GitHubMetadataService ghService = mock(GitHubMetadataService.class);
        AutoQueueTopicInventionService inventionService = mock(AutoQueueTopicInventionService.class);
        NotificationService notificationService = mock(NotificationService.class);
        InstagramProperties props = new InstagramProperties();

        // Mark a FAILED job for spf13/cobra so dedupe must NOT blacklist it
        Job failedPrior = new Job("spf13/cobra", JobStatus.FAILED);
        failedPrior.setTenantId(1L);
        failedPrior.setInstagramAccountId(account.getId());
        jobRepository.saveAndFlush(failedPrior);

        when(ghService.searchTrendingReposOrThrow(eq("Go"), eq(500), eq(10)))
                .thenReturn(List.of("spf13/cobra"));

        when(generationService.processGeneration(any(GenerationRequest.class), eq(1L)))
                .thenAnswer(inv -> {
                    GenerationRequest req = inv.getArgument(0);
                    Job job = new Job(req.topic(), JobStatus.COMPLETED);
                    job.setTenantId(1L);
                    job.setInstagramAccountId(req.instagramAccountId());
                    job.setScheduledAt(Instant.parse(req.targetDate()));
                    return jobRepository.saveAndFlush(job);
                });

        AutoQueueService service = new AutoQueueService(
                scheduleRepository,
                topicRepository,
                slotRepository,
                accountRepository,
                brandKitRepository,
                jobRepository,
                generationService,
                ghService,
                inventionService,
                notificationService,
                props,
                fixedClock,
                0L,
                Runnable::run);

        AutoQueueScheduleResponse savedSchedule = service.upsertSchedule(
                account.getId(),
                new UpsertAutoQueueScheduleRequest(
                        null,
                        true,
                        "Asia/Kolkata",
                        List.of("09:00", "18:00"),
                        "20:00",
                        List.of(
                                new RotationEntry("Go Bites", "educational", "REPO_CARD_LEGACY", 5),
                                new RotationEntry("Go Bites", "punchy", "TUTORIAL", 6)),
                        0));

        assertThat(savedSchedule.enabled()).isTrue();
        assertThat(savedSchedule.slotTimes()).containsExactly("09:00", "18:00");

        int reservedFirst = service.processDueSchedules();
        int reservedSecond = service.processDueSchedules();

        assertThat(reservedFirst).isEqualTo(2);
        assertThat(reservedSecond).isZero();

        List<AutoQueueSlot> slots = slotRepository.findAll();
        assertThat(slots).hasSize(2);
        slots.sort(java.util.Comparator.comparing(AutoQueueSlot::getScheduledAt));

        // Slot 1: 2027-01-02 09:00 IST == 03:30 UTC (REPO_CARD_LEGACY -> discovered spf13/cobra)
        AutoQueueSlot morning = slots.get(0);
        assertThat(morning.getScheduledAt()).isEqualTo(Instant.parse("2027-01-02T03:30:00Z"));
        assertThat(morning.getSlotState()).isEqualTo(AutoQueueSlotState.QUEUED);
        assertThat(morning.getSourceKind()).isEqualTo(AutoQueueSourceKind.GITHUB_DISCOVERY);
        assertThat(morning.getJobId()).isNotNull();

        // Slot 2: 2027-01-02 18:00 IST == 12:30 UTC (TUTORIAL -> empty backlog -> loud ERROR + webhook)
        AutoQueueSlot evening = slots.get(1);
        assertThat(evening.getScheduledAt()).isEqualTo(Instant.parse("2027-01-02T12:30:00Z"));
        assertThat(evening.getSlotState()).isEqualTo(AutoQueueSlotState.ERROR);
        assertThat(evening.getErrorCode()).isEqualTo("NO_TOPIC");

        // Unattended scheduler MUST NEVER invoke Gemini topic invention
        verify(inventionService, never()).inventTopics(any(), anyString(), anyString(), anyInt(), any());
        verify(notificationService).notifyAutoQueueAlert(
                eq("@autoqueue_test"),
                eq("18:00 IST"),
                eq("2027-01-02T12:30:00Z"),
                eq("NO_TOPIC"),
                anyString(),
                eq(evening.getId()));

        // Button-click invent-and-generate fills the evening slot preserving exact scheduledAt
        when(inventionService.inventTopics(eq(DeckFormat.TUTORIAL), eq("Go Bites"), eq("punchy"), eq(1), any()))
                .thenReturn(List.of("Go Worker Pools Step by Step"));
        AutoQueueSlotResponse fixed = service.inventAndGenerateForSlot(evening.getId());
        assertThat(fixed.slotState()).isEqualTo("QUEUED");
        assertThat(fixed.sourceKind()).isEqualTo("GEMINI_INVENTED");
        assertThat(fixed.scheduledAt()).isEqualTo(Instant.parse("2027-01-02T12:30:00Z"));
        assertThat(fixed.jobId()).isNotNull();

        // Account deletion is blocked with ConflictException while schedule references it
        assertThatThrownBy(() -> instagramAccountService.deleteAccount(account.getId()))
                .isInstanceOf(InstagramAccountService.ConflictException.class);
    }

    @Test
    void uniqueConstraintsEnforcedAndQuotaErrorReturns429WithRetryAfter() throws Exception {
        AutoQueueSchedule first = new AutoQueueSchedule();
        first.setId(UUID.randomUUID());
        first.setTenantId(1L);
        first.setInstagramAccountId(account.getId());
        first.setSlotTimesJson("[\"09:00\",\"18:00\"]");
        first.setRotationJson("[]");
        first.setCreatedAt(Instant.now());
        first.setUpdatedAt(Instant.now());
        scheduleRepository.saveAndFlush(first);

        AutoQueueSchedule dup = new AutoQueueSchedule();
        dup.setId(UUID.randomUUID());
        dup.setTenantId(1L);
        dup.setInstagramAccountId(account.getId());
        dup.setSlotTimesJson("[\"09:00\"]");
        dup.setRotationJson("[]");
        dup.setCreatedAt(Instant.now());
        dup.setUpdatedAt(Instant.now());
        assertThatThrownBy(() -> scheduleRepository.saveAndFlush(dup))
                .isInstanceOf(DataIntegrityViolationException.class);

        AutoQueueTopicInventionService inventionService = mock(AutoQueueTopicInventionService.class);
        when(inventionService.inventTopics(any(), anyString(), anyString(), anyInt(), any()))
                .thenThrow(new AiQuotaExceededException(
                        "Gemini API quota exceeded for model gemini-3.5-flash (limit: 20). Please retry in 2m 0s.",
                        null,
                        "gemini-3.5-flash",
                        20,
                        "requests",
                        "2m 0s",
                        120L));

        AutoQueueService service = new AutoQueueService(
                scheduleRepository,
                topicRepository,
                slotRepository,
                accountRepository,
                brandKitRepository,
                jobRepository,
                mock(GenerationService.class),
                mock(GitHubMetadataService.class),
                inventionService,
                mock(NotificationService.class),
                new InstagramProperties(),
                Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC),
                0L,
                Runnable::run);

        MockMvc mvc = MockMvcBuilders.standaloneSetup(new AutoQueueController(service))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        mvc.perform(post("/api/v1/auto-queue/topics/invent")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"deckFormat":"TUTORIAL","pillar":"Go Bites","tone":"educational","count":2}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "120"))
                .andExpect(jsonPath("$.code").value("AI_QUOTA_EXCEEDED"))
                .andExpect(jsonPath("$.model").value("gemini-3.5-flash"))
                .andExpect(jsonPath("$.limit").value(20));

        // Verify bulk topic dedupe
        var created = service.createTopics(new CreateAutoQueueTopicsRequest(
                List.of(
                        new CreateAutoQueueTopicsRequest.TopicItemInput("Go generics deep dive", null, null, null, null, null, null),
                        new CreateAutoQueueTopicsRequest.TopicItemInput("go generics deep dive", null, null, null, null, null, null)),
                null,
                "Go Bites",
                "educational",
                "TUTORIAL",
                6,
                "MANUAL"));
        assertThat(created).hasSize(1);
    }

    @Test
    void triggerScheduleForDateDoesNotThrowNpeWhenSlotsHaveNoJobId() {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);

        AutoQueueService service = new AutoQueueService(
                scheduleRepository,
                topicRepository,
                slotRepository,
                accountRepository,
                brandKitRepository,
                jobRepository,
                mock(GenerationService.class),
                mock(GitHubMetadataService.class),
                mock(AutoQueueTopicInventionService.class),
                mock(NotificationService.class),
                new InstagramProperties(),
                fixedClock,
                0L,
                Runnable::run);

        service.upsertSchedule(
                account.getId(),
                new UpsertAutoQueueScheduleRequest(
                        null,
                        true,
                        "Asia/Kolkata",
                        List.of("09:00", "18:00"),
                        "20:00",
                        List.of(new RotationEntry("Go Bites", "punchy", "TUTORIAL", 6)),
                        0));

        // Empty backlog puts all slots in ERROR state with jobId == null;
        // listSlots inside triggerScheduleForDate must not NPE on Map.of().get(null).
        List<AutoQueueSlotResponse> slots = service.triggerScheduleForDate(account.getId(), null);
        assertThat(slots).hasSize(2);
        assertThat(slots).allSatisfy(slot -> {
            assertThat(slot.slotState()).isEqualTo("ERROR");
            assertThat(slot.jobId()).isNull();
            assertThat(slot.job()).isNull();
        });
    }

    @Test
    void skipAndRegenerateRejectActiveOrPublishedJobsWithConflictAndPreserveState() throws Exception {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);
        GenerationService generationService = mock(GenerationService.class);
        AutoQueueService service = new AutoQueueService(
                scheduleRepository,
                topicRepository,
                slotRepository,
                accountRepository,
                brandKitRepository,
                jobRepository,
                generationService,
                mock(GitHubMetadataService.class),
                mock(AutoQueueTopicInventionService.class),
                mock(NotificationService.class),
                new InstagramProperties(),
                fixedClock,
                0L,
                Runnable::run);

        AutoQueueScheduleResponse sched = service.upsertSchedule(
                account.getId(),
                new UpsertAutoQueueScheduleRequest(
                        null,
                        true,
                        "Asia/Kolkata",
                        List.of("09:00"),
                        "20:00",
                        List.of(new RotationEntry("Go Bites", "punchy", "TUTORIAL", 6)),
                        0));

        MockMvc mvc = MockMvcBuilders.standaloneSetup(new AutoQueueController(service))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        List<JobStatus> blockedStatuses = List.of(
                JobStatus.APPROVED, JobStatus.PUBLISHING, JobStatus.PUBLISHED);
        int offsetHours = 1;
        for (JobStatus blockedStatus : blockedStatuses) {
            Instant slotTime = Instant.parse("2027-01-05T03:30:00Z").plusSeconds(offsetHours * 3600L);
            offsetHours++;

            Job job = new Job("Blocked topic " + blockedStatus, blockedStatus);
            job.setTenantId(1L);
            job.setInstagramAccountId(account.getId());
            job.setScheduledAt(slotTime);
            job = jobRepository.saveAndFlush(job);

            AutoQueueSlot slot = new AutoQueueSlot();
            slot.setId(UUID.randomUUID());
            slot.setTenantId(1L);
            slot.setScheduleId(sched.id());
            slot.setInstagramAccountId(account.getId());
            slot.setScheduledAt(slotTime);
            slot.setSlotLabel("09:00 IST");
            slot.setSlotState(AutoQueueSlotState.QUEUED);
            slot.setDeckFormat("TUTORIAL");
            slot.setPillar("Go Bites");
            slot.setTone("punchy");
            slot.setSlideCount(6);
            slot.setJobId(job.getId());
            slot.setCreatedAt(fixedClock.instant());
            slot.setUpdatedAt(fixedClock.instant());
            slot = slotRepository.saveAndFlush(slot);
            UUID slotId = slot.getId();

            assertThatThrownBy(() -> service.skipSlot(slotId))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining(blockedStatus.name())
                    .hasMessageContaining("Publish Queue");

            assertThatThrownBy(() -> service.regenerateSlot(slotId))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining(blockedStatus.name())
                    .hasMessageContaining("Publish Queue");

            mvc.perform(post("/api/v1/auto-queue/slots/" + slotId + "/skip"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString(blockedStatus.name())));

            mvc.perform(post("/api/v1/auto-queue/slots/" + slotId + "/regenerate"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString(blockedStatus.name())));

            AutoQueueSlot unchanged = slotRepository.findById(slotId).orElseThrow();
            assertThat(unchanged.getSlotState()).isEqualTo(AutoQueueSlotState.QUEUED);
            assertThat(unchanged.getJobId()).isEqualTo(job.getId());
        }

        verify(generationService, never()).processGeneration(any(GenerationRequest.class), any());
    }

    @Test
    void skipAndRegenerateAllowCompletedFailedAndPublishFailedJobs() {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);
        GenerationService generationService = mock(GenerationService.class);
        AutoQueueService service = new AutoQueueService(
                scheduleRepository,
                topicRepository,
                slotRepository,
                accountRepository,
                brandKitRepository,
                jobRepository,
                generationService,
                mock(GitHubMetadataService.class),
                mock(AutoQueueTopicInventionService.class),
                mock(NotificationService.class),
                new InstagramProperties(),
                fixedClock,
                0L,
                Runnable::run);

        AutoQueueScheduleResponse sched = service.upsertSchedule(
                account.getId(),
                new UpsertAutoQueueScheduleRequest(
                        null,
                        true,
                        "Asia/Kolkata",
                        List.of("09:00"),
                        "20:00",
                        List.of(new RotationEntry("Go Bites", "punchy", "TUTORIAL", 6)),
                        0));

        List<JobStatus> mutableStatuses = List.of(
                JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.PUBLISH_FAILED);
        int offsetHours = 1;
        for (JobStatus mutableStatus : mutableStatuses) {
            Instant skipTime = Instant.parse("2027-01-06T03:30:00Z").plusSeconds(offsetHours * 3600L);
            Instant regenTime = Instant.parse("2027-01-07T03:30:00Z").plusSeconds(offsetHours * 3600L);
            offsetHours++;

            Job skipJob = new Job("Skip topic " + mutableStatus, mutableStatus);
            skipJob.setTenantId(1L);
            skipJob.setInstagramAccountId(account.getId());
            skipJob.setScheduledAt(skipTime);
            skipJob = jobRepository.saveAndFlush(skipJob);

            AutoQueueSlot skipSlot = new AutoQueueSlot();
            skipSlot.setId(UUID.randomUUID());
            skipSlot.setTenantId(1L);
            skipSlot.setScheduleId(sched.id());
            skipSlot.setInstagramAccountId(account.getId());
            skipSlot.setScheduledAt(skipTime);
            skipSlot.setSlotLabel("09:00 IST");
            skipSlot.setSlotState(AutoQueueSlotState.QUEUED);
            skipSlot.setDeckFormat("TUTORIAL");
            skipSlot.setPillar("Go Bites");
            skipSlot.setTone("punchy");
            skipSlot.setSlideCount(6);
            skipSlot.setJobId(skipJob.getId());
            skipSlot.setCreatedAt(fixedClock.instant());
            skipSlot.setUpdatedAt(fixedClock.instant());
            skipSlot = slotRepository.saveAndFlush(skipSlot);

            AutoQueueSlotResponse skipped = service.skipSlot(skipSlot.getId());
            assertThat(skipped.slotState()).isEqualTo("SKIPPED");

            Job regenJob = new Job("Regen topic " + mutableStatus, mutableStatus);
            regenJob.setTenantId(1L);
            regenJob.setInstagramAccountId(account.getId());
            regenJob.setScheduledAt(regenTime);
            regenJob = jobRepository.saveAndFlush(regenJob);

            AutoQueueSlot regenSlot = new AutoQueueSlot();
            regenSlot.setId(UUID.randomUUID());
            regenSlot.setTenantId(1L);
            regenSlot.setScheduleId(sched.id());
            regenSlot.setInstagramAccountId(account.getId());
            regenSlot.setScheduledAt(regenTime);
            regenSlot.setSlotLabel("09:00 IST");
            regenSlot.setSlotState(AutoQueueSlotState.QUEUED);
            regenSlot.setDeckFormat("TUTORIAL");
            regenSlot.setPillar("Go Bites");
            regenSlot.setTone("punchy");
            regenSlot.setSlideCount(6);
            regenSlot.setJobId(regenJob.getId());
            regenSlot.setCreatedAt(fixedClock.instant());
            regenSlot.setUpdatedAt(fixedClock.instant());
            regenSlot = slotRepository.saveAndFlush(regenSlot);

            AutoQueueSlotResponse regenerated = service.regenerateSlot(regenSlot.getId());
            // Empty backlog in this test marks slot ERROR after clearing old jobId, proving guard passed.
            assertThat(regenerated.jobId()).isNull();
            assertThat(regenerated.errorCode()).isEqualTo("NO_TOPIC");
        }
    }
}
