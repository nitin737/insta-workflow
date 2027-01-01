package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.entity.AutoQueueSchedule;
import com.instaworkflow.api.entity.AutoQueueSlot;
import com.instaworkflow.api.entity.AutoQueueSlotState;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.AutoQueueScheduleRepository;
import com.instaworkflow.api.repository.AutoQueueSlotRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.JobConflictException;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class JobManagementEndpointsTests {

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private AutoQueueSlotRepository autoQueueSlotRepository;

    @Autowired
    private AutoQueueScheduleRepository autoQueueScheduleRepository;

    @Autowired
    private InstagramAccountRepository instagramAccountRepository;

    @Autowired
    private GenerationService generationService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;
    private InstagramProperties instagramProperties;

    @BeforeEach
    void setUp() {
        instagramProperties = new InstagramProperties();
        instagramProperties.setDryRun(true);
        GenerationController controller = new GenerationController(
                generationService, mock(JobEventService.class), instagramProperties);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @AfterEach
    void tearDown() {
        autoQueueSlotRepository.deleteAll();
        autoQueueScheduleRepository.deleteAll();
        jobRepository.deleteAll();
        instagramAccountRepository.deleteAll();
    }

    private Job saveJob(String topic, JobStatus status, Long tenantId) {
        Job job = new Job(topic, status);
        job.setTenantId(tenantId);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/" + topic + "-1.png"));
        job.setScheduledAt(Instant.parse("2027-01-10T09:00:00Z"));
        return jobRepository.save(job);
    }

    private AutoQueueSlot saveSlotLinkedToJob(Job job) {
        InstagramAccount account = new InstagramAccount();
        account.setId(UUID.randomUUID());
        account.setTenantId(1L);
        account.setIgUserId("ig_" + UUID.randomUUID().toString().substring(0, 8));
        account.setHandle("@handle_" + UUID.randomUUID().toString().substring(0, 6));
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        account.setCreatedAt(Instant.now());
        account.setUpdatedAt(Instant.now());
        account = instagramAccountRepository.save(account);

        AutoQueueSchedule schedule = new AutoQueueSchedule();
        schedule.setId(UUID.randomUUID());
        schedule.setTenantId(1L);
        schedule.setInstagramAccountId(account.getId());
        schedule.setEnabled(false);
        schedule.setTimezone("Asia/Kolkata");
        schedule.setSlotTimesJson("[\"09:00\"]");
        schedule.setGenerateAtTime("20:00");
        schedule.setRotationJson("[]");
        schedule.setRotationCursor(0);
        schedule.setCreatedAt(Instant.now());
        schedule.setUpdatedAt(Instant.now());
        schedule = autoQueueScheduleRepository.save(schedule);

        AutoQueueSlot slot = new AutoQueueSlot();
        slot.setId(UUID.randomUUID());
        slot.setTenantId(1L);
        slot.setScheduleId(schedule.getId());
        slot.setInstagramAccountId(account.getId());
        slot.setScheduledAt(Instant.parse("2027-01-10T03:30:00Z"));
        slot.setSlotLabel("09:00 IST");
        slot.setJobId(job.getId());
        slot.setSlotState(AutoQueueSlotState.QUEUED);
        slot.setCreatedAt(Instant.now());
        slot.setUpdatedAt(Instant.now());
        return autoQueueSlotRepository.save(slot);
    }

    @ParameterizedTest
    @EnumSource(value = JobStatus.class, names = {"PENDING", "GENERATING", "RENDERING", "COMPLETED", "APPROVED", "FAILED", "PUBLISH_FAILED"})
    void deleteJobSucceedsAndCascadesImageUrlsForDeletableStatuses(JobStatus status) throws Exception {
        Job job = saveJob("delete-" + status.name().toLowerCase(), status, 1L);
        UUID id = job.getId();

        Integer beforeUrls = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM job_image_urls WHERE job_id = ?", Integer.class, id);
        assertThat(beforeUrls).isEqualTo(1);

        mockMvc.perform(delete("/api/v1/carousels/{jobId}", id))
                .andExpect(status().isNoContent());

        assertThat(jobRepository.findById(id)).isEmpty();
        Integer afterUrls = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM job_image_urls WHERE job_id = ?", Integer.class, id);
        assertThat(afterUrls).isEqualTo(0);
    }

    @ParameterizedTest
    @EnumSource(value = JobStatus.class, names = {"PUBLISHING", "PUBLISHED"})
    void deleteJobReturns409ForProtectedStatuses(JobStatus status) throws Exception {
        Job job = saveJob("blocked-" + status.name().toLowerCase(), status, 1L);

        mockMvc.perform(delete("/api/v1/carousels/{jobId}", job.getId()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("JOB_NOT_DELETABLE"))
                .andExpect(jsonPath("$.status").value(status.name()));

        assertThat(jobRepository.findById(job.getId())).isPresent();
    }

    @Test
    void deleteJobReturns404ForMissingOrCrossTenantJobAndAllowsLegacyNullTenant() throws Exception {
        mockMvc.perform(delete("/api/v1/carousels/{jobId}", UUID.randomUUID()))
                .andExpect(status().isNotFound());

        Job otherTenant = saveJob("other-tenant-job", JobStatus.COMPLETED, 2L);
        mockMvc.perform(delete("/api/v1/carousels/{jobId}", otherTenant.getId()))
                .andExpect(status().isNotFound());
        assertThat(jobRepository.findById(otherTenant.getId())).isPresent();

        Job legacyJob = saveJob("legacy-null-tenant", JobStatus.FAILED, null);
        mockMvc.perform(delete("/api/v1/carousels/{jobId}", legacyJob.getId()))
                .andExpect(status().isNoContent());
        assertThat(jobRepository.findById(legacyJob.getId())).isEmpty();
    }

    @Test
    void deleteJobMarksLinkedAutoQueueSlotSkippedAndPreservesRepurposedChild() throws Exception {
        Job parent = saveJob("parent-carousel", JobStatus.COMPLETED, 1L);
        AutoQueueSlot slot = saveSlotLinkedToJob(parent);

        Job child = new Job("child-story", JobStatus.COMPLETED);
        child.setTenantId(1L);
        child.setMediaFormat("STORY");
        child.setSourceJobId(parent.getId());
        child = jobRepository.save(child);

        mockMvc.perform(delete("/api/v1/carousels/{jobId}", parent.getId()))
                .andExpect(status().isNoContent());

        AutoQueueSlot updatedSlot = autoQueueSlotRepository.findById(slot.getId()).orElseThrow();
        assertThat(updatedSlot.getSlotState()).isEqualTo(AutoQueueSlotState.SKIPPED);
        assertThat(updatedSlot.getJobId()).isNull();
        assertThat(updatedSlot.getErrorCode()).isEqualTo("JOB_DELETED");

        Job reloadedChild = jobRepository.findById(child.getId()).orElseThrow();
        assertThat(reloadedChild.getSourceJobId()).isNull();
    }

    @Test
    void deleteJobRollsBackAutoQueueSlotUpdateWhenAtomicDeleteRaces() {
        Job job = saveJob("race-delete-job", JobStatus.APPROVED, 1L);
        AutoQueueSlot slot = saveSlotLinkedToJob(job);

        // Simulate PublisherScheduler claiming APPROVED -> PUBLISHING concurrently
        JobRepository raceRepo = mock(JobRepository.class);
        Job publishingSnapshot = new Job("race-delete-job", JobStatus.PUBLISHING);
        publishingSnapshot.setId(job.getId());
        publishingSnapshot.setTenantId(1L);
        org.mockito.Mockito.when(raceRepo.findById(job.getId()))
                .thenReturn(java.util.Optional.of(job))
                .thenReturn(java.util.Optional.of(publishingSnapshot));
        org.mockito.Mockito.when(raceRepo.deleteIfStatusIn(
                eq(job.getId()), eq(1L), eq(true), eq(GenerationService.DELETABLE_JOB_STATUSES)))
                .thenReturn(0);

        GenerationService raceService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                mock(StorageService.class),
                raceRepo,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                null,
                null,
                autoQueueSlotRepository,
                null,
                null,
                null);

        assertThatThrownBy(() -> raceService.deleteJob(job.getId(), 1L))
                .isInstanceOf(JobConflictException.class)
                .satisfies(ex -> {
                    JobConflictException conflict = (JobConflictException) ex;
                    assertThat(conflict.getCode()).isEqualTo("JOB_NOT_DELETABLE");
                    assertThat(conflict.getCurrentStatus()).isEqualTo(JobStatus.PUBLISHING);
                });

        verify(raceRepo).deleteIfStatusIn(
                eq(job.getId()), eq(1L), eq(true), eq(GenerationService.DELETABLE_JOB_STATUSES));
        // Clean up slot/job created by test setup
        autoQueueSlotRepository.deleteById(slot.getId());
    }

    @Test
    void unapproveJobClearsOrKeepsScheduleAndRejectsNonApprovedStatuses() throws Exception {
        Job clearJob = saveJob("unapprove-clear", JobStatus.APPROVED, 1L);
        mockMvc.perform(post("/api/v1/carousels/{jobId}/unapprove", clearJob.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"clearSchedule\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.scheduledAt").doesNotExist());
        assertThat(jobRepository.findById(clearJob.getId()).orElseThrow().getScheduledAt()).isNull();

        Job keepJob = saveJob("unapprove-keep", JobStatus.APPROVED, 1L);
        Instant originalScheduled = keepJob.getScheduledAt();
        mockMvc.perform(post("/api/v1/carousels/{jobId}/unapprove", keepJob.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"clearSchedule\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.scheduledAt").value(originalScheduled.toString()));

        Job completedJob = saveJob("unapprove-completed", JobStatus.COMPLETED, 1L);
        mockMvc.perform(post("/api/v1/carousels/{jobId}/unapprove", completedJob.getId()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("JOB_NOT_APPROVED"))
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        Job otherTenant = saveJob("unapprove-other-tenant", JobStatus.APPROVED, 2L);
        mockMvc.perform(post("/api/v1/carousels/{jobId}/unapprove", otherTenant.getId()))
                .andExpect(status().isNotFound());
    }

    @Test
    void bulkDeleteHandlesPartialSuccessAndRejectsInvalidCounts() throws Exception {
        mockMvc.perform(post("/api/v1/carousels/bulk-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"jobIds\":[]}"))
                .andExpect(status().isBadRequest());

        StringBuilder tooMany = new StringBuilder("{\"jobIds\":[");
        for (int i = 0; i < 51; i++) {
            if (i > 0) tooMany.append(',');
            tooMany.append('"').append(UUID.randomUUID()).append('"');
        }
        tooMany.append("]}");
        mockMvc.perform(post("/api/v1/carousels/bulk-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(tooMany.toString()))
                .andExpect(status().isBadRequest());

        Job deletable = saveJob("bulk-deletable", JobStatus.FAILED, 1L);
        Job published = saveJob("bulk-published", JobStatus.PUBLISHED, 1L);
        UUID missing = UUID.randomUUID();

        String body = """
                {"jobIds":["%s","%s","%s"],"cleanupAssets":false}
                """.formatted(deletable.getId(), published.getId(), missing);

        mockMvc.perform(post("/api/v1/carousels/bulk-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deletedIds[0]").value(deletable.getId().toString()))
                .andExpect(jsonPath("$.deletedIds.length()").value(1))
                .andExpect(jsonPath("$.skipped.length()").value(2));

        assertThat(jobRepository.findById(deletable.getId())).isEmpty();
        assertThat(jobRepository.findById(published.getId())).isPresent();
    }

    @Test
    void deleteJobCleansUnreferencedAssetsAndPublishesDeletedSseEvent() throws Exception {
        StorageService storage = mock(StorageService.class);
        JobEventService events = mock(JobEventService.class);
        GenerationService svc = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                storage,
                jobRepository,
                mock(GitHubMetadataService.class),
                events,
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                null,
                null,
                autoQueueSlotRepository,
                null,
                null,
                null);
        Job job = saveJob("asset-cleanup-job", JobStatus.FAILED, 1L);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/image/upload/v123/my_slide_1.png"));
        job.setPdfUrl("https://res.cloudinary.com/demo/raw/upload/v123/my_deck.pdf");
        job.setVideoUrl("https://res.cloudinary.com/demo/video/upload/v123/my_reel.mp4");
        job = jobRepository.save(job);

        svc.deleteJob(job.getId(), 1L, true);

        verify(events).publishDeleted(job.getId());
        verify(storage, org.mockito.Mockito.timeout(2000)).deleteImage("my_slide_1");
        verify(storage, org.mockito.Mockito.timeout(2000)).deletePdf("my_deck");
        verify(storage, org.mockito.Mockito.timeout(2000)).deleteVideo("my_reel");
    }

    @Test
    void deleteJobSkipsAssetCleanupWhenUrlStillReferencedByAnotherJob() throws Exception {
        StorageService storage = mock(StorageService.class);
        GenerationService svc = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                storage,
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                null,
                null,
                autoQueueSlotRepository,
                null,
                null,
                null);
        String sharedUrl = "https://res.cloudinary.com/demo/image/upload/v99/shared_slide.png";
        Job job1 = saveJob("shared-1", JobStatus.FAILED, 1L);
        job1.setImageUrls(List.of(sharedUrl));
        job1 = jobRepository.save(job1);

        Job job2 = saveJob("shared-2", JobStatus.COMPLETED, 1L);
        job2.setImageUrls(List.of(sharedUrl));
        jobRepository.save(job2);

        svc.deleteJob(job1.getId(), 1L, true);

        verify(storage, org.mockito.Mockito.after(200).never()).deleteImage("shared_slide");
    }
}
