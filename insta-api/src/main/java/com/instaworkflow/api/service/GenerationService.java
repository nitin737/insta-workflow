package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;

@Service
public class GenerationService {

    private static final Logger log = LoggerFactory.getLogger(GenerationService.class);

    @Value("classpath:prompts/carousel-generation-prompt.st")
    private Resource promptResource;

    private final ChatModel chatModel;
    private final RenderingService renderingService;
    private final JobRepository jobRepository;
    private final GitHubMetadataService gitHubMetadataService;
    private final JobEventService jobEventService;
    private final CodeValidationService codeValidationService;
    private final NotificationService notificationService;
    private final PublisherScheduler publisherScheduler;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public GenerationService(
            ChatModel chatModel,
            RenderingService renderingService,
            JobRepository jobRepository,
            GitHubMetadataService gitHubMetadataService,
            JobEventService jobEventService,
            CodeValidationService codeValidationService,
            NotificationService notificationService,
            PublisherScheduler publisherScheduler) {
        this.chatModel = chatModel;
        this.renderingService = renderingService;
        this.jobRepository = jobRepository;
        this.gitHubMetadataService = gitHubMetadataService;
        this.jobEventService = jobEventService;
        this.codeValidationService = codeValidationService;
        this.notificationService = notificationService;
        this.publisherScheduler = publisherScheduler;
    }

    public Job submitGenerationAsync(final GenerationRequest request) {
        return submitGenerationAsync(request, null);
    }

    public Job submitGenerationAsync(final GenerationRequest request, final Long tenantId) {
        Job job = createInitialJob(request, tenantId);
        UUID jobId = job.getId();
        CompletableFuture.runAsync(() -> executeJobPipeline(jobId, request), Executors.newVirtualThreadPerTaskExecutor());
        return job;
    }

    public Job processGeneration(final GenerationRequest request) {
        return processGeneration(request, null);
    }

    public Job processGeneration(final GenerationRequest request, final Long tenantId) {
        Job job = createInitialJob(request, tenantId);
        return executeJobPipeline(job.getId(), request);
    }

    public Job getJob(UUID jobId) {
        return jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));
    }

    public Job getJob(UUID jobId, Long tenantId) {
        return jobRepository.findByIdAndTenantId(jobId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found: " + jobId));
    }

    public List<Job> listRecentJobs() {
        return jobRepository.findTop20ByOrderByCreatedAtDesc();
    }

    public List<Job> listRecentJobs(Long tenantId) {
        return jobRepository.findTop20ByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    public Job approveJob(UUID jobId, LocalDateTime scheduledAt) {
        return approveJob(getJob(jobId), scheduledAt);
    }

    public Job approveJob(UUID jobId, Long tenantId, LocalDateTime scheduledAt) {
        return approveJob(getJob(jobId, tenantId), scheduledAt);
    }

    private Job approveJob(Job job, LocalDateTime scheduledAt) {
        if (job.getStatus() != JobStatus.COMPLETED && job.getStatus() != JobStatus.APPROVED) {
            throw new IllegalStateException("Job must be COMPLETED before approval, current status: " + job.getStatus());
        }
        if (scheduledAt != null) {
            job.setScheduledAt(scheduledAt);
        }
        updateJobStatus(job, JobStatus.APPROVED, "Job approved for publishing");
        return jobRepository.save(job);
    }

    public Job publishNow(UUID jobId) {
        return publishNow(getJob(jobId));
    }

    public Job publishNow(UUID jobId, Long tenantId) {
        return publishNow(getJob(jobId, tenantId));
    }

    private Job publishNow(Job job) {
        if (job.getStatus() != JobStatus.APPROVED) {
            throw new IllegalStateException(
                    "Job must be APPROVED before publishing now, current status: " + job.getStatus());
        }
        return publisherScheduler.publishJob(job);
    }

    public Job retryJob(UUID jobId, boolean resetContainer) {
        return retryJob(getJob(jobId), resetContainer);
    }

    public Job retryJob(UUID jobId, Long tenantId, boolean resetContainer) {
        return retryJob(getJob(jobId, tenantId), resetContainer);
    }

    private Job retryJob(Job job, boolean resetContainer) {
        if (job.getStatus() != JobStatus.PUBLISH_FAILED) {
            throw new IllegalStateException(
                    "Job must be PUBLISH_FAILED before retrying, current status: " + job.getStatus());
        }
        job.setErrorMessage(null);
        if (resetContainer) {
            job.setInstagramContainerId(null);
        }
        job.setStatus(JobStatus.APPROVED);
        Job saved = jobRepository.save(job);
        jobEventService.publish(
                saved.getId(),
                JobStatus.APPROVED,
                resetContainer
                        ? "Job reset for publish retry (container cleared)"
                        : "Job queued for publish retry");
        return saved;
    }

    private Job createInitialJob(GenerationRequest request, Long tenantId) {
        var job = new Job(request.topic(), JobStatus.PENDING);
        job.setTenantId(tenantId);
        job.setPillar(request.pillar());
        job.setTone(request.tone());
        job.setTemplateName(request.templateName());
        job.setScheduledAt(parseTargetDate(request.targetDate()));
        job = jobRepository.save(job);
        log.info("Created new job with ID: {} for topic: {} (tenantId={})", job.getId(), job.getTopic(), tenantId);
        jobEventService.publish(job.getId(), JobStatus.PENDING, "Job queued");
        return job;
    }

    private Job executeJobPipeline(UUID jobId, GenerationRequest request) {
        Job job = getJob(jobId);
        try {
            updateJobStatus(job, JobStatus.GENERATING, "Generating carousel content with AI + GitHub grounding");
            var rawData = generateCarouselJSON(request);
            var validation = codeValidationService.sanitizeAndValidate(rawData, request.pillar());
            var data = validation.data();

            job.setCaption(data.caption());
            if (data.hashtags() != null && !data.hashtags().isEmpty()) {
                job.setHashtags(String.join(",", data.hashtags()));
            }
            try {
                job.setCarouselJson(objectMapper.writeValueAsString(data));
            } catch (Exception ex) {
                log.warn("Could not serialize carouselJson for job {}: {}", jobId, ex.getMessage());
            }

            updateJobStatus(job, JobStatus.RENDERING, "Rendering slides and running visual QA");
            var artifacts = renderingService.renderCarouselWithArtifacts(
                    data, request.templateName(), request.pillar(), request.tone(), true);

            job.setImageUrls(artifacts.imageUrls());
            job.setPdfUrl(artifacts.pdfUrl());
            job.setQaScore(artifacts.qaScore());
            job.setQaNotes(artifacts.qaNotes());
            updateJobStatus(job, JobStatus.COMPLETED, "Carousel rendered successfully");
            Job saved = jobRepository.save(job);
            notificationService.notifyJobReady(saved);
            return saved;

        } catch (Exception e) {
            log.error("Error processing generation request for job ID: {}", job.getId(), e);
            job.setErrorMessage(e.getMessage());
            updateJobStatus(job, JobStatus.FAILED, e.getMessage());
            throw new RuntimeException("Failed to process generation request", e);
        }
    }

    public CarouselData generateCarouselJSON(final GenerationRequest request) {
        var outputConverter = new BeanOutputConverter<>(CarouselData.class);
        var format = outputConverter.getFormat();
        var topic = request.topic();
        var pillar = request.pillar() != null ? request.pillar() : "Go Bites";
        var tone = request.tone() != null ? request.tone() : "educational";

        Optional<GitHubMetadataService.GitHubRepoStats> ghStats = gitHubMetadataService.fetchRepoStats(topic);
        String githubContext = ghStats.map(GitHubMetadataService.GitHubRepoStats::toPromptContext).orElse("");

        log.info("Starting JSON generation for topic: {} (pillar={}, tone={}, githubGrounded={})",
                topic, pillar, tone, ghStats.isPresent());

        var promptTemplate = new PromptTemplate(promptResource);
        var prompt = promptTemplate.create(Map.of(
                "topic", topic,
                "pillar", pillar,
                "tone", tone,
                "githubContext", githubContext,
                "format", format));

        log.debug("Calling chat model for topic");
        var response = chatModel.call(prompt).getResult().getOutput().getText();

        log.debug("Successfully received response from chat model, converting to CarouselData");
        CarouselData data = outputConverter.convert(response);
        if (data != null && ghStats.isPresent() && data.slide1() != null) {
            data = data.toBuilder()
                    .slide1(ghStats.get().applyToSlide1(data.slide1()))
                    .build();
        }
        return data;
    }

    private void updateJobStatus(Job job, JobStatus status, String message) {
        job.setStatus(status);
        jobRepository.save(job);
        jobEventService.publish(job.getId(), status, message);
        log.debug("Updated job {} status to {}", job.getId(), status);
    }

    private LocalDateTime parseTargetDate(String targetDate) {
        if (targetDate == null || targetDate.isBlank()) {
            return null;
        }
        try {
            return OffsetDateTime.parse(targetDate).toLocalDateTime();
        } catch (Exception e) {
            try {
                return LocalDateTime.parse(targetDate);
            } catch (Exception ignored) {
                log.warn("Invalid targetDate '{}', ignoring schedule", targetDate);
                return null;
            }
        }
    }
}
