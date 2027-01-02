package com.instaworkflow.api.service;

import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.controller.ThreadsAutoQueueController;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.threadsautoqueue.CreateThreadsTopicsRequest;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueSlotResponse;
import com.instaworkflow.api.dto.threadsautoqueue.UpsertThreadsScheduleRequest;
import com.instaworkflow.api.entity.AutoQueueSourceKind;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.entity.ThreadsAutoQueueSchedule;
import com.instaworkflow.api.entity.ThreadsAutoQueueSlot;
import com.instaworkflow.api.entity.ThreadsAutoQueueSlotState;
import com.instaworkflow.api.entity.ThreadsPostStyle;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueScheduleRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueSlotRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueTopicRepository;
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
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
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
        "threads.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "threads.encryption.key-version=1",
        "threads.dry-run=true"
})
class ThreadsAutoQueueServiceTest {

    @Autowired
    private ThreadsAutoQueueScheduleRepository scheduleRepository;
    @Autowired
    private ThreadsAutoQueueTopicRepository topicRepository;
    @Autowired
    private ThreadsAutoQueueSlotRepository slotRepository;
    @Autowired
    private ThreadsAccountRepository accountRepository;
    @Autowired
    private BrandKitRepository brandKitRepository;
    @Autowired
    private JobRepository jobRepository;
    @Autowired
    private ThreadsAccountService threadsAccountService;
    @Autowired
    private GenerationService generationService;
    @Autowired
    private ThreadsCredentialResolver threadsCredentialResolver;
    @Autowired
    private ThreadsTokenCryptoService threadsTokenCryptoService;

    private ThreadsAccount account;

    @BeforeEach
    void setUp() {
        slotRepository.deleteAll();
        topicRepository.deleteAll();
        scheduleRepository.deleteAll();
        jobRepository.deleteAll();
        accountRepository.deleteAll();

        Instant now = Instant.parse("2027-01-01T10:00:00Z");
        account = new ThreadsAccount();
        account.setId(UUID.randomUUID());
        account.setTenantId(1L);
        account.setThreadsUserId("th-aq-" + UUID.randomUUID());
        account.setHandle("@threads_aq_test");
        account.setEncryptedAccessToken(threadsTokenCryptoService.encrypt("dry-run-test-token", 1L, account.getId()));
        account.setTokenUpdatedAt(now);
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
    void repoNoteUsesGitHubDiscoveryAndDedupeWhileTipFailsLoudlyWithNoTopicAlert() {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);

        ThreadsTextGenerationService textGen = mock(ThreadsTextGenerationService.class);
        GitHubDiscoveryService ghDiscovery = mock(GitHubDiscoveryService.class);
        GitHubMetadataService ghMetadata = mock(GitHubMetadataService.class);
        AutoQueueTopicInventionService invention = mock(AutoQueueTopicInventionService.class);
        NotificationService notifications = mock(NotificationService.class);

        // Prior FAILED Threads job for spf13/cobra must NOT blacklist it.
        Job failedPrior = new Job("spf13/cobra", JobStatus.FAILED);
        failedPrior.setTenantId(1L);
        failedPrior.setThreadsAccountId(account.getId());
        failedPrior.setMediaFormat("THREADS_TEXT");
        jobRepository.saveAndFlush(failedPrior);

        // Prior COMPLETED job for gin-gonic/gin MUST blacklist it for this Threads account.
        Job usedPrior = new Job("gin-gonic/gin", JobStatus.COMPLETED);
        usedPrior.setTenantId(1L);
        usedPrior.setThreadsAccountId(account.getId());
        usedPrior.setMediaFormat("THREADS_TEXT");
        jobRepository.saveAndFlush(usedPrior);

        when(ghDiscovery.searchTrendingReposOrThrow(eq("Go"), eq(500), eq(10)))
                .thenReturn(List.of("gin-gonic/gin", "spf13/cobra"));

        GitHubMetadataService.GitHubRepoStats stats = new GitHubMetadataService.GitHubRepoStats(
                "spf13", "cobra", "40k", 2900, 400, "Apache-2.0", "v1.9.0",
                "A Commander for modern Go CLI interactions", "Go", 98.0, 2.0,
                List.of("cli", "go"), List.of(), "README");
        when(ghMetadata.fetchRepoStats("spf13/cobra")).thenReturn(Optional.of(stats));

        when(textGen.generateAndSaveJob(
                eq(1L), eq(account.getId()), any(), eq("spf13/cobra"),
                eq(ThreadsPostStyle.REPO_NOTE), eq("Go Bites"), eq("educational"),
                any(Instant.class), contains("spf13/cobra")))
                .thenAnswer(inv -> {
                    Job job = new Job("spf13/cobra", JobStatus.COMPLETED);
                    job.setTenantId(1L);
                    job.setThreadsAccountId(account.getId());
                    job.setMediaFormat("THREADS_TEXT");
                    job.setPublishToThreads(true);
                    job.setThreadsStatus(null);
                    job.setThreadsText("Check out spf13/cobra (40k stars) — https://github.com/spf13/cobra");
                    job.setScheduledAt(inv.getArgument(7));
                    return jobRepository.saveAndFlush(job);
                });

        ThreadsAutoQueueService service = new ThreadsAutoQueueService(
                scheduleRepository, topicRepository, slotRepository, accountRepository,
                brandKitRepository, jobRepository, textGen, ghDiscovery, ghMetadata,
                invention, notifications, new ThreadsProperties(), fixedClock, 0L, Runnable::run);

        service.upsertSchedule(account.getId(), new UpsertThreadsScheduleRequest(
                null, true, "Asia/Kolkata",
                List.of("09:00", "14:00"), "20:00",
                List.of("REPO_NOTE", "TIP"), 0));

        assertThat(service.processDueSchedules()).isEqualTo(2);
        assertThat(service.processDueSchedules()).isZero();

        List<ThreadsAutoQueueSlot> slots = slotRepository.findAll();
        slots.sort(Comparator.comparing(ThreadsAutoQueueSlot::getScheduledAt));

        // Slot 1: REPO_NOTE grounded with spf13/cobra -> READY
        ThreadsAutoQueueSlot morning = slots.get(0);
        assertThat(morning.getSlotState()).isEqualTo(ThreadsAutoQueueSlotState.READY);
        assertThat(morning.getSourceKind()).isEqualTo(AutoQueueSourceKind.GITHUB_DISCOVERY);
        assertThat(morning.getJobId()).isNotNull();

        // Slot 2: TIP with empty backlog -> ERROR / NO_TOPIC + webhook alert
        ThreadsAutoQueueSlot afternoon = slots.get(1);
        assertThat(afternoon.getSlotState()).isEqualTo(ThreadsAutoQueueSlotState.ERROR);
        assertThat(afternoon.getErrorCode()).isEqualTo("NO_TOPIC");

        verify(ghDiscovery, org.mockito.Mockito.times(1))
                .searchTrendingReposOrThrow(eq("Go"), eq(500), eq(10));
        verify(invention, never()).inventTopics(any(), anyString(), anyString(), anyInt(), any());
        verify(notifications).notifyAutoQueueAlert(
                eq("@threads_aq_test"),
                eq("14:00 IST"),
                eq(afternoon.getScheduledAt().toString()),
                eq("NO_TOPIC"),
                anyString(),
                eq(afternoon.getId()));

        // Account deletion is blocked while referenced by Threads Auto-Queue schedule
        assertThatThrownBy(() -> threadsAccountService.deleteAccount(account.getId()))
                .isInstanceOf(ThreadsAccountService.ConflictException.class);
    }

    @Test
    void endToEndTriggerApproveAndPublisherDryRunValidatesTextWithoutCallingInstagram() {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);

        ThreadsTextGenerationService textGen = mock(ThreadsTextGenerationService.class);
        when(textGen.generateAndSaveJob(
                eq(1L), eq(account.getId()), any(), eq("Stop ignoring context cancellation"),
                eq(ThreadsPostStyle.HOT_TAKE), eq("Go Bites"), eq("punchy"),
                any(Instant.class), any()))
                .thenAnswer(inv -> {
                    Job job = new Job("Stop ignoring context cancellation", JobStatus.COMPLETED);
                    job.setTenantId(1L);
                    job.setThreadsAccountId(account.getId());
                    job.setMediaFormat("THREADS_TEXT");
                    job.setPublishToThreads(true);
                    job.setThreadsStatus(null);
                    job.setThreadsText("Hot take: always propagate ctx.Err() instead of swallowing it.");
                    job.setScheduledAt(inv.getArgument(7));
                    return jobRepository.saveAndFlush(job);
                });

        ThreadsProperties props = new ThreadsProperties();
        props.setDryRun(true);

        ThreadsAutoQueueService service = new ThreadsAutoQueueService(
                scheduleRepository, topicRepository, slotRepository, accountRepository,
                brandKitRepository, jobRepository, textGen,
                mock(GitHubDiscoveryService.class), mock(GitHubMetadataService.class),
                mock(AutoQueueTopicInventionService.class), mock(NotificationService.class),
                props, fixedClock, 0L, Runnable::run);

        service.createTopics(new CreateThreadsTopicsRequest(
                account.getId(),
                List.of(new CreateThreadsTopicsRequest.TopicInput(
                        "Stop ignoring context cancellation", "Go Bites", "punchy", "HOT_TAKE", "MANUAL"))));

        service.upsertSchedule(account.getId(), new UpsertThreadsScheduleRequest(
                null, true, "Asia/Kolkata", List.of("09:00"), "20:00", List.of("HOT_TAKE"), 0));

        List<ThreadsAutoQueueSlotResponse> triggered =
                service.triggerScheduleForDate(account.getId(), LocalDate.of(2027, 1, 2));
        assertThat(triggered).hasSize(1);
        ThreadsAutoQueueSlotResponse slot = triggered.get(0);
        assertThat(slot.slotState()).isEqualTo("READY");
        assertThat(slot.jobId()).isNotNull();

        // Approve the job with an overdue scheduledAt -> sets threadsStatus=PENDING
        Job approved = generationService.approveJob(slot.jobId(), Instant.parse("2027-01-01T14:00:00Z"));
        assertThat(approved.getStatus()).isEqualTo(JobStatus.APPROVED);
        assertThat(approved.getThreadsStatus()).isEqualTo(ThreadsPublishStatus.PENDING);

        // Instagram findReadyToPublish must EXCLUDE THREADS_TEXT jobs!
        assertThat(jobRepository.findReadyToPublish(JobStatus.APPROVED, Instant.parse("2027-01-01T14:45:00Z")))
                .isEmpty();

        // Threads findReadyToPublishToThreads MUST include it!
        assertThat(jobRepository.findReadyToPublishToThreads(
                ThreadsPublishStatus.PENDING, Instant.parse("2027-01-01T14:45:00Z")))
                .extracting(Job::getId)
                .containsExactly(slot.jobId());

        InstagramPublisherService igPublisher = mock(InstagramPublisherService.class);
        ThreadsPublisherService threadsPublisher = new ThreadsPublisherService(
                props, null, jobRepository, threadsCredentialResolver);
        PublisherScheduler scheduler = new PublisherScheduler(
                jobRepository, igPublisher, threadsPublisher,
                mock(JobEventService.class), mock(NotificationService.class), fixedClock);

        scheduler.schedulePublishing();

        verify(igPublisher, never()).publish(any(Job.class));
        Job afterDryRun = jobRepository.findById(slot.jobId()).orElseThrow();
        assertThat(afterDryRun.getThreadsErrorMessage()).isNull();
        assertThat(afterDryRun.getThreadsStatus()).isEqualTo(ThreadsPublishStatus.PENDING);
    }

    @Test
    void uniqueScheduleConstraintAndQuota429MappingWork() throws Exception {
        ThreadsAutoQueueSchedule first = new ThreadsAutoQueueSchedule();
        first.setId(UUID.randomUUID());
        first.setTenantId(1L);
        first.setThreadsAccountId(account.getId());
        first.setSlotTimesJson("[\"09:00\"]");
        first.setStyleRotationJson("[\"TIP\"]");
        first.setCreatedAt(Instant.now());
        first.setUpdatedAt(Instant.now());
        scheduleRepository.saveAndFlush(first);

        ThreadsAutoQueueSchedule dup = new ThreadsAutoQueueSchedule();
        dup.setId(UUID.randomUUID());
        dup.setTenantId(1L);
        dup.setThreadsAccountId(account.getId());
        dup.setSlotTimesJson("[\"14:00\"]");
        dup.setStyleRotationJson("[\"TIP\"]");
        dup.setCreatedAt(Instant.now());
        dup.setUpdatedAt(Instant.now());
        assertThatThrownBy(() -> scheduleRepository.saveAndFlush(dup))
                .isInstanceOf(DataIntegrityViolationException.class);

        AutoQueueTopicInventionService invention = mock(AutoQueueTopicInventionService.class);
        when(invention.inventTopics(eq(DeckFormat.TUTORIAL), anyString(), anyString(), anyInt(), any()))
                .thenThrow(new AiQuotaExceededException(
                        "Gemini API quota exceeded. Please retry in 1m 30s.",
                        null, "gemini-3.5-flash", 20, "requests", "1m 30s", 90L));

        ThreadsAutoQueueService service = new ThreadsAutoQueueService(
                scheduleRepository, topicRepository, slotRepository, accountRepository,
                brandKitRepository, jobRepository, mock(ThreadsTextGenerationService.class),
                mock(GitHubDiscoveryService.class), mock(GitHubMetadataService.class),
                invention, mock(NotificationService.class), new ThreadsProperties(),
                Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC), 0L, Runnable::run);

        MockMvc mvc = MockMvcBuilders.standaloneSetup(new ThreadsAutoQueueController(service))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        mvc.perform(post("/api/v1/threads-auto-queue/topics/invent")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"postStyle":"TIP","pillar":"Go Bites","tone":"educational","count":2}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "90"))
                .andExpect(jsonPath("$.code").value("AI_QUOTA_EXCEEDED"));
    }

    @Test
    void unapproveClearsPendingThreadsStatusAndRepoNoteFailsLoudlyWhenGroundingEmptyAndReleasesTopic() {
        Clock fixedClock = Clock.fixed(Instant.parse("2027-01-01T14:45:00Z"), ZoneOffset.UTC);

        // 1. Unapprove clears PENDING threadsStatus so PublisherScheduler won't publish unapproved job
        Job draft = new Job("Draft post", JobStatus.COMPLETED);
        draft.setTenantId(1L);
        draft.setThreadsAccountId(account.getId());
        draft.setMediaFormat("THREADS_TEXT");
        draft.setPublishToThreads(true);
        draft.setThreadsText("Valid short post.");
        draft = jobRepository.saveAndFlush(draft);

        Job approved = generationService.approveJob(draft.getId(), Instant.parse("2027-01-02T03:30:00Z"));
        assertThat(approved.getThreadsStatus()).isEqualTo(ThreadsPublishStatus.PENDING);

        Job unapproved = generationService.unapproveJob(draft.getId(), 1L, true);
        assertThat(unapproved.getStatus()).isEqualTo(JobStatus.COMPLETED);
        assertThat(unapproved.getThreadsStatus()).isNull();
        assertThat(jobRepository.findReadyToPublishToThreads(
                ThreadsPublishStatus.PENDING, Instant.parse("2027-01-02T10:00:00Z")))
                .isEmpty();

        // 2. REPO_NOTE with empty fetchRepoStats fails with GROUNDING_FAILED and releases backlog topic to PENDING
        GitHubMetadataService ghMetadata = mock(GitHubMetadataService.class);
        when(ghMetadata.fetchRepoStats("owner/missing-repo")).thenReturn(Optional.empty());
        ThreadsTextGenerationService textGen = mock(ThreadsTextGenerationService.class);
        NotificationService notifications = mock(NotificationService.class);

        ThreadsAutoQueueService service = new ThreadsAutoQueueService(
                scheduleRepository, topicRepository, slotRepository, accountRepository,
                brandKitRepository, jobRepository, textGen,
                mock(GitHubDiscoveryService.class), ghMetadata,
                mock(AutoQueueTopicInventionService.class), notifications,
                new ThreadsProperties(), fixedClock, 0L, Runnable::run);

        var createdTopics = service.createTopics(new CreateThreadsTopicsRequest(
                account.getId(),
                List.of(new CreateThreadsTopicsRequest.TopicInput(
                        "owner/missing-repo", "Go Bites", "educational", "REPO_NOTE", "MANUAL"))));
        UUID topicId = createdTopics.get(0).id();

        service.upsertSchedule(account.getId(), new UpsertThreadsScheduleRequest(
                null, true, "America/New_York",
                List.of("09:00"), "20:00", List.of("REPO_NOTE"), 0));

        List<ThreadsAutoQueueSlotResponse> slots =
                service.triggerScheduleForDate(account.getId(), LocalDate.of(2027, 1, 2));
        assertThat(slots).hasSize(1);
        assertThat(slots.get(0).slotState()).isEqualTo("ERROR");
        assertThat(slots.get(0).errorCode()).isEqualTo("GROUNDING_FAILED");
        assertThat(slots.get(0).slotLabel()).isEqualTo("09:00 America/New_York");

        verify(textGen, never()).generateAndSaveJob(
                any(), any(), any(), anyString(), any(), anyString(), anyString(), any(), any());
        assertThat(topicRepository.findById(topicId).orElseThrow().getStatus())
                .isEqualTo(com.instaworkflow.api.entity.AutoQueueTopicStatus.PENDING);

        // 3. Omitting required slotTimes fails with 400 matching contract.yaml
        assertThatThrownBy(() -> service.upsertSchedule(account.getId(), new UpsertThreadsScheduleRequest(
                null, true, "Asia/Kolkata", List.of(), "20:00", List.of("TIP"), 0)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("slotTimes");
    }
}
