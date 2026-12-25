package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class GenerationPublishEndpointsTests {

    @Autowired
    private JobRepository jobRepository;

    private InstagramProperties instagramProperties;
    private InstagramPublisherService publisherService;
    private JobEventService jobEventService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        instagramProperties = new InstagramProperties();
        instagramProperties.setDryRun(false);

        publisherService = mock(InstagramPublisherService.class);
        when(publisherService.isDryRun()).thenAnswer(inv -> instagramProperties.isDryRun());

        jobEventService = mock(JobEventService.class);
        PublisherScheduler scheduler = new PublisherScheduler(jobRepository, publisherService, jobEventService);

        GenerationService generationService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                mock(StorageService.class),
                jobRepository,
                mock(GitHubMetadataService.class),
                jobEventService,
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                scheduler);

        GenerationController controller = new GenerationController(
                generationService, jobEventService, instagramProperties);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    private Job saveJob(String topic, JobStatus status) {
        Job job = new Job(topic, status);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setScheduledAt(LocalDateTime.of(2026, 12, 25, 18, 0));
        return jobRepository.save(job);
    }

    @Test
    void req07_publishNowTransitionsApprovedJobThroughPublishingToPublished() throws Exception {
        Job job = saveJob("publish-now-success", JobStatus.APPROVED);
        doAnswer(inv -> {
            Job target = inv.getArgument(0);
            target.setInstagramContainerId("carousel-42");
            target.setInstagramMediaId("media-42");
            return null;
        }).when(publisherService).publishCarousel(any(Job.class));

        mockMvc.perform(post("/api/v1/carousels/{jobId}/publish-now", job.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.instagramContainerId").value("carousel-42"))
                .andExpect(jsonPath("$.instagramMediaId").value("media-42"))
                .andExpect(jsonPath("$.dryRun").value(false));

        InOrder order = inOrder(jobEventService);
        order.verify(jobEventService).publish(eq(job.getId()), eq(JobStatus.PUBLISHING), anyString());
        order.verify(jobEventService).publish(eq(job.getId()), eq(JobStatus.PUBLISHED), anyString());

        Job reloaded = jobRepository.findById(job.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo(JobStatus.PUBLISHED);
        assertThat(reloaded.getInstagramMediaId()).isEqualTo("media-42");
    }

    @Test
    void req07_publishNowRecordsPublishFailedWhenPublisherThrows() throws Exception {
        Job job = saveJob("publish-now-failure", JobStatus.APPROVED);
        doThrow(new IllegalStateException("Container failed with status_code=ERROR"))
                .when(publisherService).publishCarousel(any(Job.class));

        mockMvc.perform(post("/api/v1/carousels/{jobId}/publish-now", job.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISH_FAILED"))
                .andExpect(jsonPath("$.errorMessage").value("Container failed with status_code=ERROR"));

        Job reloaded = jobRepository.findById(job.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(reloaded.getErrorMessage()).isEqualTo("Container failed with status_code=ERROR");
    }

    @Test
    void req19_publishNowReturns409WhenJobIsNotApproved() throws Exception {
        Job job = saveJob("publish-now-completed", JobStatus.COMPLETED);

        mockMvc.perform(post("/api/v1/carousels/{jobId}/publish-now", job.getId()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("APPROVED")));

        verify(publisherService, never()).publishCarousel(any());
    }

    @Test
    void req08_retryTransitionsFailedJobToApprovedAndHonorsResetContainer() throws Exception {
        Job resumeJob = saveJob("retry-resume", JobStatus.PUBLISH_FAILED);
        resumeJob.setErrorMessage("Rate limit");
        resumeJob.setInstagramContainerId("carousel-keep");
        jobRepository.save(resumeJob);

        mockMvc.perform(post("/api/v1/carousels/{jobId}/retry", resumeJob.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.errorMessage").doesNotExist())
                .andExpect(jsonPath("$.instagramContainerId").value("carousel-keep"));

        Job resetJob = saveJob("retry-reset", JobStatus.PUBLISH_FAILED);
        resetJob.setErrorMessage("Expired container");
        resetJob.setInstagramContainerId("carousel-drop");
        jobRepository.save(resetJob);

        mockMvc.perform(post("/api/v1/carousels/{jobId}/retry", resetJob.getId())
                        .param("resetContainer", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.errorMessage").doesNotExist())
                .andExpect(jsonPath("$.instagramContainerId").doesNotExist());

        Job reloadedReset = jobRepository.findById(resetJob.getId()).orElseThrow();
        assertThat(reloadedReset.getInstagramContainerId()).isNull();
        assertThat(reloadedReset.getErrorMessage()).isNull();
    }

    @Test
    void req20_retryReturns409WhenJobIsNotPublishFailed() throws Exception {
        Job job = saveJob("retry-published", JobStatus.PUBLISHED);

        mockMvc.perform(post("/api/v1/carousels/{jobId}/retry", job.getId()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("PUBLISH_FAILED")));
    }

    @Test
    void req10_getEndpointsExposeObservabilityFieldsAndGlobalDryRunFlag() throws Exception {
        instagramProperties.setDryRun(true);

        Job job = saveJob("observability-job", JobStatus.PUBLISH_FAILED);
        job.setInstagramContainerId("carousel-obs");
        job.setInstagramMediaId("media-obs");
        job.setErrorMessage("Sample error");
        jobRepository.save(job);

        UUID id = job.getId();
        mockMvc.perform(get("/api/v1/carousels/{jobId}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramContainerId").value("carousel-obs"))
                .andExpect(jsonPath("$.instagramMediaId").value("media-obs"))
                .andExpect(jsonPath("$.dryRun").value(true))
                .andExpect(jsonPath("$.errorMessage").value("Sample error"))
                .andExpect(jsonPath("$.scheduledAt").exists());

        mockMvc.perform(get("/api/v1/carousels"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.jobId=='" + id + "')].instagramContainerId").value("carousel-obs"))
                .andExpect(jsonPath("$[?(@.jobId=='" + id + "')].instagramMediaId").value("media-obs"))
                .andExpect(jsonPath("$[?(@.jobId=='" + id + "')].dryRun").value(true));
    }

    @Test
    void req07_publishNowInDryRunLeavesJobApprovedAndEmitsDryRunEvent() throws Exception {
        instagramProperties.setDryRun(true);
        Job job = saveJob("publish-now-dry-run", JobStatus.APPROVED);

        mockMvc.perform(post("/api/v1/carousels/{jobId}/publish-now", job.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.dryRun").value(true));

        verify(jobEventService).publish(
                eq(job.getId()),
                eq(JobStatus.APPROVED),
                org.mockito.ArgumentMatchers.contains("Dry-run validated"));
    }

    @Test
    void req19_atomicClaimPreventsDoublePublishWhenJobAlreadyClaimed() {
        Job job = saveJob("atomic-claim-job", JobStatus.APPROVED);

        assertThat(jobRepository.transitionStatus(job.getId(), JobStatus.APPROVED, JobStatus.PUBLISHING))
                .isEqualTo(1);
        assertThat(jobRepository.transitionStatus(job.getId(), JobStatus.APPROVED, JobStatus.PUBLISHING))
                .isEqualTo(0);
    }

    @Test
    void req19_publishNowReturns409WhenClaimFailsAgainstConcurrentUpdate() throws Exception {
        Job job = saveJob("concurrent-claim-job", JobStatus.APPROVED);
        JobRepository raceRepo = mock(JobRepository.class);
        when(raceRepo.findById(job.getId())).thenReturn(java.util.Optional.of(job));
        when(raceRepo.transitionStatus(job.getId(), JobStatus.APPROVED, JobStatus.PUBLISHING)).thenReturn(0);

        PublisherScheduler raceScheduler = new PublisherScheduler(raceRepo, publisherService, jobEventService);
        GenerationService raceService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                mock(StorageService.class),
                raceRepo,
                mock(GitHubMetadataService.class),
                jobEventService,
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                raceScheduler);
        MockMvc raceMvc = MockMvcBuilders.standaloneSetup(
                new GenerationController(raceService, jobEventService, instagramProperties)).build();

        raceMvc.perform(post("/api/v1/carousels/{jobId}/publish-now", job.getId()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.containsString("already publishing")));

        verify(publisherService, never()).publishCarousel(any());
    }
}
