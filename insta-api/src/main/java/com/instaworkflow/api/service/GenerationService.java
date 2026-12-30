package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.DynamicDeckPayload;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.dto.ReelSpecSnapshot;
import com.instaworkflow.api.dto.ReelStoryboard;
import com.instaworkflow.api.dto.RepurposeRequest;
import com.instaworkflow.api.dto.VideoProbe;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.storage.StorageService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.unit.DataSize;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;

@Service
public class GenerationService {

    private static final Logger log = LoggerFactory.getLogger(GenerationService.class);
    public static final long DEFAULT_TENANT_ID = 1L;
    public static final int MAX_UPLOAD_SLIDES = 10;
    public static final int MAX_STATIC_JPEG_BYTES = 8 * 1024 * 1024;
    private static final byte[] PNG_SIGNATURE = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };

    @Value("classpath:prompts/carousel-generation-prompt.st")
    private Resource promptResource;

    @Value("${app.render.export-pdf:false}")
    private boolean exportPdfEnabled;

    @Value("${app.upload.max-image-size:15MB}")
    private DataSize maxImageUploadSize = DataSize.ofMegabytes(15);

    @Value("${app.upload.max-video-size:50MB}")
    private DataSize maxVideoUploadSize = DataSize.ofMegabytes(50);

    private final ChatModel chatModel;
    private final RenderingService renderingService;
    private final StorageService storageService;
    private final JobRepository jobRepository;
    private final GitHubMetadataService gitHubMetadataService;
    private final JobEventService jobEventService;
    private final CodeValidationService codeValidationService;
    private final NotificationService notificationService;
    private final PublisherScheduler publisherScheduler;
    private final BrandKitRepository brandKitRepository;
    private final InstagramAccountRepository instagramAccountRepository;
    private final ReelStoryboardService reelStoryboardService;
    private final ReelRenderingService reelRenderingService;
    private final VideoRendererClient videoRendererClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public GenerationService(
            ChatModel chatModel,
            RenderingService renderingService,
            StorageService storageService,
            JobRepository jobRepository,
            GitHubMetadataService gitHubMetadataService,
            JobEventService jobEventService,
            CodeValidationService codeValidationService,
            NotificationService notificationService,
            PublisherScheduler publisherScheduler,
            BrandKitRepository brandKitRepository,
            InstagramAccountRepository instagramAccountRepository,
            ReelStoryboardService reelStoryboardService,
            ReelRenderingService reelRenderingService,
            VideoRendererClient videoRendererClient) {
        this.chatModel = chatModel;
        this.renderingService = renderingService;
        this.storageService = storageService;
        this.jobRepository = jobRepository;
        this.gitHubMetadataService = gitHubMetadataService;
        this.jobEventService = jobEventService;
        this.codeValidationService = codeValidationService;
        this.notificationService = notificationService;
        this.publisherScheduler = publisherScheduler;
        this.brandKitRepository = brandKitRepository;
        this.instagramAccountRepository = instagramAccountRepository;
        this.reelStoryboardService = reelStoryboardService;
        this.reelRenderingService = reelRenderingService;
        this.videoRendererClient = videoRendererClient;
    }

    public GenerationService(
            ChatModel chatModel,
            RenderingService renderingService,
            StorageService storageService,
            JobRepository jobRepository,
            GitHubMetadataService gitHubMetadataService,
            JobEventService jobEventService,
            CodeValidationService codeValidationService,
            NotificationService notificationService,
            PublisherScheduler publisherScheduler,
            BrandKitRepository brandKitRepository,
            InstagramAccountRepository instagramAccountRepository) {
        this(
                chatModel,
                renderingService,
                storageService,
                jobRepository,
                gitHubMetadataService,
                jobEventService,
                codeValidationService,
                notificationService,
                publisherScheduler,
                brandKitRepository,
                instagramAccountRepository,
                null,
                null,
                null);
    }

    public GenerationService(
            ChatModel chatModel,
            RenderingService renderingService,
            StorageService storageService,
            JobRepository jobRepository,
            GitHubMetadataService gitHubMetadataService,
            JobEventService jobEventService,
            CodeValidationService codeValidationService,
            NotificationService notificationService,
            PublisherScheduler publisherScheduler) {
        this(
                chatModel,
                renderingService,
                storageService,
                jobRepository,
                gitHubMetadataService,
                jobEventService,
                codeValidationService,
                notificationService,
                publisherScheduler,
                null,
                null);
    }

    public Job submitGenerationAsync(final GenerationRequest request) {
        return submitGenerationAsync(request, DEFAULT_TENANT_ID);
    }

    public Job submitGenerationAsync(final GenerationRequest request, final Long tenantId) {
        long effectiveTenantId = tenantId != null ? tenantId : DEFAULT_TENANT_ID;
        validateFormatAndSlideCount(request);
        ResolvedJobRouting routing = resolveRouting(
                request != null ? request.brandKitId() : null,
                request != null ? request.instagramAccountId() : null,
                request != null ? request.mediaFormat() : null,
                request != null ? request.aspectRatio() : null,
                effectiveTenantId);
        MediaFormat mediaFormat = MediaFormat.parseOrDefault(routing.mediaFormat());
        if (mediaFormat.isReel()) {
            ReelStoryboardService.resolveTargetDurationSeconds(
                    request != null ? request.targetDurationSeconds() : null);
        }
        Job job = createInitialJob(request, effectiveTenantId, routing);
        UUID jobId = job.getId();
        CompletableFuture.runAsync(() -> executeJobPipeline(jobId, request), Executors.newVirtualThreadPerTaskExecutor());
        return job;
    }

    public Job processGeneration(final GenerationRequest request) {
        return processGeneration(request, DEFAULT_TENANT_ID);
    }

    public Job processGeneration(final GenerationRequest request, final Long tenantId) {
        long effectiveTenantId = tenantId != null ? tenantId : DEFAULT_TENANT_ID;
        validateFormatAndSlideCount(request);
        ResolvedJobRouting routing = resolveRouting(
                request != null ? request.brandKitId() : null,
                request != null ? request.instagramAccountId() : null,
                request != null ? request.mediaFormat() : null,
                request != null ? request.aspectRatio() : null,
                effectiveTenantId);
        MediaFormat mediaFormat = MediaFormat.parseOrDefault(routing.mediaFormat());
        if (mediaFormat.isReel()) {
            ReelStoryboardService.resolveTargetDurationSeconds(
                    request != null ? request.targetDurationSeconds() : null);
        }
        Job job = createInitialJob(request, effectiveTenantId, routing);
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

    public List<Job> listRecentJobs(UUID instagramAccountId) {
        return listRecentJobs(DEFAULT_TENANT_ID, instagramAccountId);
    }

    public List<Job> listRecentJobs(Long tenantId, UUID instagramAccountId) {
        return jobRepository.findTop20ByTenantIdAndInstagramAccountIdOrderByCreatedAtDesc(
                tenantId, instagramAccountId);
    }

    public List<Job> listJobsInRange(LocalDateTime from, LocalDateTime to) {
        return jobRepository.findInDateRange(from, to);
    }

    public List<Job> listJobsInRange(Long tenantId, LocalDateTime from, LocalDateTime to) {
        return jobRepository.findByTenantIdInDateRange(tenantId, from, to);
    }

    public List<Job> listJobsInRange(UUID instagramAccountId, LocalDateTime from, LocalDateTime to) {
        return listJobsInRange(DEFAULT_TENANT_ID, instagramAccountId, from, to);
    }

    public List<Job> listJobsInRange(Long tenantId, UUID instagramAccountId, LocalDateTime from, LocalDateTime to) {
        return jobRepository.findByTenantIdAndInstagramAccountIdInDateRange(
                tenantId, instagramAccountId, from, to);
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

    public Job repurposeJob(UUID sourceJobId, RepurposeRequest request, Long tenantId) {
        long effectiveTenantId = tenantId != null ? tenantId : DEFAULT_TENANT_ID;
        Job source = jobRepository.findById(sourceJobId)
                .orElseThrow(() -> new NoSuchElementException("Job not found: " + sourceJobId));
        if (!java.util.Objects.equals(source.getTenantId(), effectiveTenantId)) {
            throw new NoSuchElementException("Job not found: " + sourceJobId);
        }
        if (MediaFormat.parseOrDefault(source.getMediaFormat()) != MediaFormat.CAROUSEL) {
            throw new IllegalArgumentException("Only CAROUSEL jobs can be repurposed.");
        }

        if (request == null || request.targetFormat() == null || request.targetFormat().isBlank()) {
            throw new IllegalArgumentException(
                    "'targetFormat' is required. Supported values: SINGLE_IMAGE, STORY, REEL.");
        }
        final MediaFormat targetFormat;
        try {
            targetFormat = MediaFormat.parseOrDefault(request.targetFormat());
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Invalid 'targetFormat' value '" + request.targetFormat().trim()
                            + "'. Supported values: SINGLE_IMAGE, STORY, REEL.");
        }
        if (!targetFormat.isStaticSingleFrame() && !targetFormat.isReel()) {
            throw new IllegalArgumentException(
                    "Invalid 'targetFormat' value '" + request.targetFormat().trim()
                            + "'. Supported values: SINGLE_IMAGE, STORY, REEL.");
        }

        String resolvedAspectRatio = MediaFormat.resolveAspectRatio(targetFormat, request.aspectRatio());
        LocalDateTime parsedScheduledAt = parseStrictScheduledAt(request.scheduledAt());

        if (targetFormat.isReel()) {
            return repurposeToReel(source, request, effectiveTenantId, resolvedAspectRatio, parsedScheduledAt);
        }

        int slideIndex = request.slideIndex() != null ? request.slideIndex() : 1;

        CarouselData selectedData = extractSingleSlideData(source, slideIndex);

        long targetTenantId = effectiveTenantId;
        String requestedBrandKitId = (request.brandKitId() != null && !request.brandKitId().isBlank())
                ? request.brandKitId().trim()
                : null;
        UUID requestedAccountId = request.instagramAccountId();

        ResolvedJobRouting routing;
        if (requestedBrandKitId != null) {
            routing = resolveRouting(
                    requestedBrandKitId, requestedAccountId, targetFormat.name(), resolvedAspectRatio, targetTenantId);
        } else if (requestedAccountId != null) {
            routing = resolveRouting(
                    null, requestedAccountId, targetFormat.name(), resolvedAspectRatio, targetTenantId);
        } else {
            routing = resolveRouting(
                    source.getBrandKitId(), source.getInstagramAccountId(),
                    targetFormat.name(), resolvedAspectRatio, targetTenantId);
        }

        RenderingService.SingleFrameRenderResult renderResult =
                (routing.brandKitId() != null && !routing.brandKitId().isBlank())
                        ? renderingService.renderSingleFrame(
                                selectedData,
                                source.getTemplateName(),
                                source.getPillar(),
                                source.getTone(),
                                targetFormat,
                                resolvedAspectRatio,
                                false,
                                routing.brandKitId(),
                                targetTenantId)
                        : renderingService.renderSingleFrame(
                                selectedData,
                                source.getTemplateName(),
                                source.getPillar(),
                                source.getTone(),
                                targetFormat,
                                resolvedAspectRatio,
                                false);
        RenderingService.RenderArtifacts artifacts = renderResult.artifacts();

        Job derived = new Job(source.getTopic(), JobStatus.COMPLETED);
        derived.setSourceJobId(source.getId());
        derived.setTenantId(targetTenantId);
        derived.setBrandKitId(routing.brandKitId());
        derived.setInstagramAccountId(routing.instagramAccountId());
        derived.setMediaFormat(targetFormat.name());
        derived.setAspectRatio(resolvedAspectRatio);
        derived.setPillar(source.getPillar());
        derived.setTone(source.getTone());
        derived.setTemplateName(source.getTemplateName());
        derived.setCaption(targetFormat == MediaFormat.STORY ? null : source.getCaption());
        derived.setHashtags(targetFormat == MediaFormat.STORY ? null : source.getHashtags());
        derived.setScheduledAt(parsedScheduledAt);
        derived.setImageUrls(artifacts.imageUrls());
        derived.setQaScore(artifacts.qaScore());
        derived.setQaNotes(artifacts.qaNotes());
        try {
            derived.setCarouselJson(objectMapper.writeValueAsString(selectedData));
        } catch (Exception ex) {
            log.warn("Could not serialize repurposed carouselJson for source job {}: {}",
                    sourceJobId, SecretRedactor.redact(ex.getMessage()));
        }

        Job saved = jobRepository.save(derived);
        if (renderResult.jpegBytes() != null && renderResult.jpegBytes().length > 0 && renderingService.isVisionQaEnabled()) {
            UUID derivedId = saved.getId();
            byte[] jpegCopy = renderResult.jpegBytes();
            java.util.concurrent.CompletableFuture.runAsync(() -> {
                try {
                    VisionQaService.QaReport report = renderingService.inspectSingleFrame(
                            jpegCopy, targetFormat, resolvedAspectRatio);
                    jobRepository.findById(derivedId).ifPresent(j -> {
                        j.setQaScore(report.score());
                        j.setQaNotes(report.notes());
                        jobRepository.save(j);
                    });
                } catch (Exception ex) {
                    log.warn("Async Vision QA failed for repurposed job {}: {}",
                            derivedId, SecretRedactor.redact(ex.getMessage()));
                }
            });
        }
        jobEventService.publish(
                saved.getId(),
                JobStatus.COMPLETED,
                "Repurposed slide " + slideIndex + " from job " + sourceJobId + " as " + targetFormat.name());
        log.info("Created repurposed job {} (sourceJobId={}, mediaFormat={}, aspectRatio={}, slideIndex={}, tenantId={}, accountId={})",
                saved.getId(), sourceJobId, targetFormat.name(), resolvedAspectRatio,
                slideIndex, targetTenantId, routing.instagramAccountId());
        return saved;
    }

    private Job repurposeToReel(
            Job source,
            RepurposeRequest request,
            long effectiveTenantId,
            String resolvedAspectRatio,
            LocalDateTime parsedScheduledAt) {
        if (source.getStatus() != JobStatus.COMPLETED
                && source.getStatus() != JobStatus.APPROVED
                && source.getStatus() != JobStatus.PUBLISHED) {
            throw new IllegalArgumentException(
                    "Source CAROUSEL job must be COMPLETED, APPROVED, or PUBLISHED to repurpose to REEL (got "
                            + source.getStatus() + ").");
        }
        if (reelStoryboardService == null) {
            throw new IllegalStateException("ReelStoryboardService is not configured.");
        }

        double targetDuration = ReelStoryboardService.resolveTargetDurationSeconds(request.targetDurationSeconds());
        boolean includeOutro = request.includeOutro() == null || request.includeOutro();
        String audioTrackId = (request.audioTrackId() != null && !request.audioTrackId().isBlank())
                ? request.audioTrackId().trim()
                : "none";

        String requestedBrandKitId = (request.brandKitId() != null && !request.brandKitId().isBlank())
                ? request.brandKitId().trim()
                : null;
        UUID requestedAccountId = request.instagramAccountId();
        ResolvedJobRouting routing;
        if (requestedBrandKitId != null) {
            routing = resolveRouting(
                    requestedBrandKitId, requestedAccountId, MediaFormat.REEL.name(), resolvedAspectRatio, effectiveTenantId);
        } else if (requestedAccountId != null) {
            routing = resolveRouting(
                    null, requestedAccountId, MediaFormat.REEL.name(), resolvedAspectRatio, effectiveTenantId);
        } else {
            routing = resolveRouting(
                    source.getBrandKitId(), source.getInstagramAccountId(),
                    MediaFormat.REEL.name(), resolvedAspectRatio, effectiveTenantId);
        }

        // Deterministic zero-LLM storyboard build BEFORE inserting any row
        ReelStoryboard storyboard = reelStoryboardService.buildFromCarousel(
                source, targetDuration, audioTrackId, includeOutro);

        Job derived = new Job(source.getTopic(), JobStatus.PENDING);
        derived.setSourceJobId(source.getId());
        derived.setTenantId(effectiveTenantId);
        derived.setBrandKitId(routing.brandKitId());
        derived.setInstagramAccountId(routing.instagramAccountId());
        derived.setMediaFormat(MediaFormat.REEL.name());
        derived.setAspectRatio(resolvedAspectRatio);
        derived.setPillar(source.getPillar());
        derived.setTone(source.getTone());
        derived.setTemplateName(source.getTemplateName());
        derived.setCaption(storyboard.caption());
        if (storyboard.hashtags() != null && !storyboard.hashtags().isEmpty()) {
            derived.setHashtags(String.join(",", storyboard.hashtags()));
        }
        derived.setScheduledAt(parsedScheduledAt);
        derived.setAudioTrackId(audioTrackId);
        derived.setDurationSeconds(storyboard.totalDurationSeconds());

        Job saved = jobRepository.save(derived);
        jobEventService.publish(
                saved.getId(),
                JobStatus.PENDING,
                "Queued REEL repurpose from job " + source.getId());
        UUID derivedId = saved.getId();
        CompletableFuture.runAsync(
                () -> executeReelRenderPipeline(derivedId, storyboard, "REPURPOSED"),
                Executors.newVirtualThreadPerTaskExecutor());
        log.info("Queued repurposed REEL job {} (sourceJobId={}, tenantId={}, accountId={}, audioTrackId={}, scenes={})",
                derivedId, source.getId(), effectiveTenantId, routing.instagramAccountId(),
                audioTrackId, storyboard.scenes().size());
        return saved;
    }

    private CarouselData extractSingleSlideData(Job source, int slideIndex) {
        String json = source.getCarouselJson();
        if (json == null || json.isBlank()) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' has no renderable carousel JSON.");
        }

        final CarouselData sourceData;
        try {
            sourceData = objectMapper.readValue(json, CarouselData.class);
        } catch (Exception ex) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' carousel JSON could not be parsed.", ex);
        }

        if (sourceData == null) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' has no renderable slides.");
        }

        if (sourceData.slides() != null && !sourceData.slides().isEmpty()) {
            int total = sourceData.slides().size();
            if (slideIndex < 1 || slideIndex > total) {
                throw new IllegalArgumentException(
                        "slideIndex " + slideIndex + " is out of range (1.." + total + ").");
            }
            return CarouselData.builder()
                    .topic(sourceData.topic() != null ? sourceData.topic() : source.getTopic())
                    .caption(sourceData.caption())
                    .hashtags(sourceData.hashtags())
                    .slides(List.of(sourceData.slides().get(slideIndex - 1)))
                    .build();
        }

        record LegacySlot(int slot, Object slide) {
        }
        List<LegacySlot> present = new ArrayList<>();
        if (sourceData.slide1() != null) present.add(new LegacySlot(1, sourceData.slide1()));
        if (sourceData.slide2() != null) present.add(new LegacySlot(2, sourceData.slide2()));
        if (sourceData.slide3() != null) present.add(new LegacySlot(3, sourceData.slide3()));
        if (sourceData.slide4() != null) present.add(new LegacySlot(4, sourceData.slide4()));
        if (sourceData.slide5() != null) present.add(new LegacySlot(5, sourceData.slide5()));

        if (present.isEmpty()) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' has no renderable slides.");
        }
        if (slideIndex < 1 || slideIndex > present.size()) {
            throw new IllegalArgumentException(
                    "slideIndex " + slideIndex + " is out of range (1.." + present.size() + ").");
        }

        LegacySlot chosen = present.get(slideIndex - 1);
        CarouselData.CarouselDataBuilder builder = CarouselData.builder()
                .topic(sourceData.topic() != null ? sourceData.topic() : source.getTopic())
                .caption(sourceData.caption())
                .hashtags(sourceData.hashtags());
        switch (chosen.slot()) {
            case 1 -> builder.slide1((CarouselData.Slide1) chosen.slide());
            case 2 -> builder.slide2((CarouselData.Slide2) chosen.slide());
            case 3 -> builder.slide3((CarouselData.Slide3) chosen.slide());
            case 4 -> builder.slide4((CarouselData.Slide4) chosen.slide());
            case 5 -> builder.slide5((CarouselData.Slide5) chosen.slide());
            default -> throw new IllegalStateException("Unexpected slide slot: " + chosen.slot());
        }
        return builder.build();
    }

    public Job createUploadedJob(
            List<MultipartFile> files,
            String topic,
            String caption,
            String hashtags,
            String scheduledAt,
            boolean approveImmediately,
            Long tenantId) {
        return createUploadedJob(
                files, topic, caption, hashtags, scheduledAt, approveImmediately, tenantId, null, null, null);
    }

    public Job createUploadedJob(
            List<MultipartFile> files,
            String topic,
            String caption,
            String hashtags,
            String scheduledAt,
            boolean approveImmediately,
            Long tenantId,
            String brandKitId,
            UUID instagramAccountId,
            String mediaFormat) {
        return createUploadedJob(
                files, topic, caption, hashtags, scheduledAt, approveImmediately,
                tenantId, brandKitId, instagramAccountId, mediaFormat, null);
    }

    public Job createUploadedJob(
            List<MultipartFile> files,
            String topic,
            String caption,
            String hashtags,
            String scheduledAt,
            boolean approveImmediately,
            Long tenantId,
            String brandKitId,
            UUID instagramAccountId,
            String mediaFormat,
            String aspectRatio) {
        return createUploadedJob(
                files, null, topic, caption, hashtags, scheduledAt, approveImmediately,
                tenantId, brandKitId, instagramAccountId, mediaFormat, aspectRatio, null);
    }

    public Job createUploadedJob(
            List<MultipartFile> files,
            MultipartFile cover,
            String topic,
            String caption,
            String hashtags,
            String scheduledAt,
            boolean approveImmediately,
            Long tenantId,
            String brandKitId,
            UUID instagramAccountId,
            String mediaFormat,
            String aspectRatio,
            String audioTrackId) {
        long effectiveTenantId = tenantId != null ? tenantId : DEFAULT_TENANT_ID;
        // Validate format, aspect ratio, and account routing BEFORE reading/uploading files to avoid orphaned uploads on 400.
        ResolvedJobRouting routing = resolveRouting(brandKitId, instagramAccountId, mediaFormat, aspectRatio, effectiveTenantId);
        MediaFormat resolvedMediaFormat = MediaFormat.parseOrDefault(routing.mediaFormat());

        String cleanTopic = topic != null ? topic.trim() : "";
        if (cleanTopic.isEmpty()) {
            throw new IllegalArgumentException("Topic is required.");
        }
        if (resolvedMediaFormat.isReel()) {
            return createUploadedReelJob(
                    files, cover, cleanTopic, caption, hashtags, scheduledAt, approveImmediately,
                    effectiveTenantId, routing, audioTrackId);
        }
        List<byte[]> validatedImages;
        if (resolvedMediaFormat.isStaticSingleFrame()) {
            if (files == null || files.size() != 1) {
                throw new IllegalArgumentException(
                        "Exactly 1 JPEG file is required for " + resolvedMediaFormat.name() + " uploads.");
            }
            validatedImages = validateAndReadSingleJpegFile(files.get(0), resolvedMediaFormat);
        } else {
            if (files == null || files.isEmpty()) {
                throw new IllegalArgumentException("At least 1 PNG file is required.");
            }
            if (files.size() > MAX_UPLOAD_SLIDES) {
                throw new IllegalArgumentException("At most " + MAX_UPLOAD_SLIDES + " PNG files are allowed.");
            }
            validatedImages = validateAndReadPngFiles(files);
        }

        LocalDateTime parsedScheduledAt = parseStrictScheduledAt(scheduledAt);
        String normalizedHashtags = normalizeHashtags(hashtags);
        String cleanCaption = (caption != null && !caption.isBlank()) ? caption.trim() : null;

        String safeTopic = cleanTopic.replaceAll("[^a-zA-Z0-9-_]", "").toLowerCase();
        if (safeTopic.isBlank()) {
            safeTopic = "carousel";
        }
        String prefix = "studio_" + safeTopic + "_" + UUID.randomUUID().toString().substring(0, 8);

        List<String> imageUrls = new ArrayList<>(validatedImages.size());
        List<String> uploadedFileNames = new ArrayList<>(validatedImages.size());
        for (int i = 0; i < validatedImages.size(); i++) {
            int slideNum = i + 1;
            String fileName = prefix + "_slide_" + slideNum;
            try {
                String url = storageService.saveImage(validatedImages.get(i), fileName);
                uploadedFileNames.add(fileName);
                if (url == null || url.isBlank()) {
                    throw new IllegalStateException("Storage returned an empty URL for slide " + slideNum + ".");
                }
                imageUrls.add(url);
            } catch (Exception ex) {
                log.error("Failed to upload slide {} for topic '{}': {}", slideNum, cleanTopic, ex.getMessage(), ex);
                cleanupUploadedSlides(uploadedFileNames);
                throw new IllegalStateException(
                        "Failed to upload slide " + slideNum + ": " + (ex.getMessage() != null ? ex.getMessage() : "storage error"),
                        ex);
            }
        }

        JobStatus initialStatus = approveImmediately ? JobStatus.APPROVED : JobStatus.COMPLETED;
        Job job = new Job(cleanTopic, initialStatus);
        job.setTenantId(effectiveTenantId);
        job.setBrandKitId(routing.brandKitId());
        job.setInstagramAccountId(routing.instagramAccountId());
        job.setMediaFormat(routing.mediaFormat());
        job.setAspectRatio(routing.aspectRatio());
        job.setCaption(cleanCaption);
        job.setHashtags(normalizedHashtags);
        job.setScheduledAt(parsedScheduledAt);
        job.setImageUrls(imageUrls);
        Job saved;
        try {
            saved = jobRepository.save(job);
        } catch (RuntimeException ex) {
            log.error("Failed to persist uploaded job for topic '{}': {}", cleanTopic, ex.getMessage(), ex);
            cleanupUploadedSlides(uploadedFileNames);
            throw ex;
        }
        jobEventService.publish(
                saved.getId(),
                initialStatus,
                approveImmediately
                        ? "Uploaded " + imageUrls.size() + " slides and approved for publishing"
                        : "Uploaded " + imageUrls.size() + " slides from Studio");
        log.info("Created uploaded job {} (status={}, slides={}, tenantId={}, brandKitId={}, accountId={}, mediaFormat={}, aspectRatio={})",
                saved.getId(), initialStatus, imageUrls.size(), effectiveTenantId,
                routing.brandKitId(), routing.instagramAccountId(), routing.mediaFormat(), routing.aspectRatio());
        return saved;
    }

    ResolvedJobRouting resolveRouting(
            String rawBrandKitId,
            UUID explicitAccountId,
            String rawMediaFormat,
            long tenantId) {
        return resolveRouting(rawBrandKitId, explicitAccountId, rawMediaFormat, null, tenantId);
    }

    ResolvedJobRouting resolveRouting(
            String rawBrandKitId,
            UUID explicitAccountId,
            String rawMediaFormat,
            String rawAspectRatio,
            long tenantId) {
        MediaFormat mediaFormat = MediaFormat.parseOrDefault(rawMediaFormat);
        String aspectRatio = MediaFormat.resolveAspectRatio(mediaFormat, rawAspectRatio);
        String cleanBrandKitId = (rawBrandKitId == null || rawBrandKitId.isBlank()) ? null : rawBrandKitId.trim();

        if (explicitAccountId != null) {
            if (instagramAccountRepository == null) {
                throw new IllegalStateException("InstagramAccountRepository is not configured.");
            }
            if (instagramAccountRepository.findByIdAndTenantId(explicitAccountId, tenantId).isEmpty()) {
                throw new IllegalArgumentException("Instagram account '" + explicitAccountId + "' was not found.");
            }
        }

        if (cleanBrandKitId != null) {
            if (brandKitRepository == null) {
                throw new IllegalStateException("BrandKitRepository is not configured.");
            }
            BrandKitEntity kit = brandKitRepository.findByIdAndTenantId(cleanBrandKitId, tenantId)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Brand Kit '" + cleanBrandKitId + "' was not found."));
            UUID kitAccountId = kit.getInstagramAccountId();
            if (kitAccountId != null && explicitAccountId != null && !kitAccountId.equals(explicitAccountId)) {
                throw new IllegalArgumentException(
                        "Brand Kit '" + cleanBrandKitId + "' is linked to Instagram account '" + kitAccountId
                                + "', which does not match requested instagramAccountId '" + explicitAccountId + "'.");
            }
            UUID snapshotAccountId = kitAccountId != null ? kitAccountId : explicitAccountId;
            return new ResolvedJobRouting(cleanBrandKitId, snapshotAccountId, mediaFormat.name(), aspectRatio);
        }

        return new ResolvedJobRouting(null, explicitAccountId, mediaFormat.name(), aspectRatio);
    }

    private Job createUploadedReelJob(
            List<MultipartFile> files,
            MultipartFile cover,
            String cleanTopic,
            String caption,
            String hashtags,
            String scheduledAt,
            boolean approveImmediately,
            long effectiveTenantId,
            ResolvedJobRouting routing,
            String audioTrackId) {
        if (files == null || files.size() != 1) {
            throw new IllegalArgumentException("Exactly 1 MP4 file is required for REEL uploads.");
        }
        MultipartFile videoFile = files.get(0);
        if (videoFile == null || videoFile.isEmpty()) {
            throw new IllegalArgumentException("Uploaded MP4 file for REEL is empty.");
        }
        long maxVideoBytes = Math.min(
                maxVideoUploadSize != null ? maxVideoUploadSize.toBytes() : VideoProbe.MAX_VIDEO_BYTES,
                VideoProbe.MAX_VIDEO_BYTES);
        if (videoFile.getSize() > maxVideoBytes) {
            throw new IllegalArgumentException(
                    "REEL MP4 exceeds the " + maxVideoBytes + " byte limit (" + videoFile.getSize() + " bytes).");
        }
        String contentType = videoFile.getContentType();
        if (contentType != null && !contentType.isBlank()
                && !"video/mp4".equalsIgnoreCase(contentType.trim())) {
            throw new IllegalArgumentException(
                    "REEL upload must be an MP4 video (got content type '" + contentType + "').");
        }

        byte[] coverBytes = null;
        if (cover != null && !cover.isEmpty()) {
            long maxImgBytes = maxImageUploadSize != null ? maxImageUploadSize.toBytes() : 15L * 1024 * 1024;
            if (cover.getSize() > maxImgBytes) {
                throw new IllegalArgumentException(
                        "REEL cover image exceeds the " + maxImgBytes + " byte limit.");
            }
            String coverType = cover.getContentType();
            if (coverType != null && !coverType.isBlank()) {
                String normalized = coverType.trim().toLowerCase();
                if (!MediaType.IMAGE_JPEG_VALUE.equals(normalized)
                        && !"image/jpg".equals(normalized)
                        && !MediaType.IMAGE_PNG_VALUE.equals(normalized)) {
                    throw new IllegalArgumentException(
                            "REEL cover image must be JPEG or PNG (got content type '" + coverType + "').");
                }
            }
            try {
                coverBytes = cover.getBytes();
            } catch (IOException ex) {
                throw new IllegalArgumentException("Failed to read REEL cover image bytes.", ex);
            }
            if (!hasJpegSignature(coverBytes) && !hasPngSignature(coverBytes)) {
                throw new IllegalArgumentException("REEL cover image is not a valid JPEG or PNG file.");
            }
        }

        LocalDateTime parsedScheduledAt = parseStrictScheduledAt(scheduledAt);
        String normalizedHashtags = normalizeHashtags(hashtags);
        String cleanCaption = (caption != null && !caption.isBlank()) ? caption.trim() : null;
        String normalizedAudioTrackId = (audioTrackId != null && !audioTrackId.isBlank()) ? audioTrackId.trim() : "none";

        if (videoRendererClient == null) {
            throw new IllegalStateException("video-renderer client is not configured; cannot probe uploaded MP4.");
        }

        Path tempMp4 = null;
        String uploadedCoverName = null;
        String uploadedVideoName = null;
        try {
            tempMp4 = Files.createTempFile("reel-upload-", ".mp4");
            videoFile.transferTo(tempMp4);
            long actualSize = Files.size(tempMp4);
            if (actualSize > maxVideoBytes) {
                throw new IllegalArgumentException(
                        "REEL MP4 exceeds the " + maxVideoBytes + " byte limit (" + actualSize + " bytes).");
            }

            // Probe and validate BEFORE uploading anything to storage (zero orphaned assets on 400)
            VideoProbe probe = videoRendererClient.probeFile(tempMp4);
            probe.validateCompliance(maxVideoBytes);

            String safeTopic = cleanTopic.replaceAll("[^a-zA-Z0-9-_]", "").toLowerCase();
            if (safeTopic.isBlank()) {
                safeTopic = "reel";
            }
            String prefix = "studio_" + safeTopic + "_" + UUID.randomUUID().toString().substring(0, 8);

            String coverUrl = null;
            if (coverBytes != null) {
                String coverName = prefix + "_cover";
                coverUrl = storageService.saveImage(coverBytes, coverName);
                uploadedCoverName = coverName;
                if (coverUrl == null || coverUrl.isBlank()) {
                    throw new IllegalStateException("Storage returned an empty URL for REEL cover image.");
                }
            }

            String videoName = prefix + "_reel";
            String videoUrl = storageService.saveVideo(tempMp4, videoName);
            uploadedVideoName = videoName;
            if (videoUrl == null || videoUrl.isBlank()) {
                throw new IllegalStateException("Storage returned an empty URL for REEL MP4.");
            }

            ReelSpecSnapshot snapshot = new ReelSpecSnapshot("UPLOADED", null, probe, null, normalizedAudioTrackId);
            String reelSpecJson = objectMapper.writeValueAsString(snapshot);

            JobStatus initialStatus = approveImmediately ? JobStatus.APPROVED : JobStatus.COMPLETED;
            Job job = new Job(cleanTopic, initialStatus);
            job.setTenantId(effectiveTenantId);
            job.setBrandKitId(routing.brandKitId());
            job.setInstagramAccountId(routing.instagramAccountId());
            job.setMediaFormat(MediaFormat.REEL.name());
            job.setAspectRatio(routing.aspectRatio());
            job.setCaption(cleanCaption);
            job.setHashtags(normalizedHashtags);
            job.setScheduledAt(parsedScheduledAt);
            job.setVideoUrl(videoUrl);
            job.setCoverUrl(coverUrl);
            job.setDurationSeconds(probe.durationSeconds());
            job.setVideoSizeBytes(probe.fileSizeBytes());
            job.setAudioTrackId(normalizedAudioTrackId);
            job.setReelSpecJson(reelSpecJson);

            Job saved = jobRepository.save(job);
            jobEventService.publish(
                    saved.getId(),
                    initialStatus,
                    approveImmediately
                            ? "Uploaded REEL MP4 and approved for publishing"
                            : "Uploaded REEL MP4 from Studio");
            return saved;
        } catch (IllegalArgumentException ex) {
            cleanupUploadedReelAssets(uploadedCoverName, uploadedVideoName);
            throw ex;
        } catch (VideoRendererUnavailableException ex) {
            cleanupUploadedReelAssets(uploadedCoverName, uploadedVideoName);
            throw ex;
        } catch (Exception ex) {
            cleanupUploadedReelAssets(uploadedCoverName, uploadedVideoName);
            throw new IllegalStateException(
                    "Failed to upload REEL: " + SecretRedactor.redact(ex.getMessage()), ex);
        } finally {
            if (tempMp4 != null) {
                try {
                    Files.deleteIfExists(tempMp4);
                } catch (Exception ignored) {
                    // Best-effort cleanup
                }
            }
        }
    }

    private void cleanupUploadedReelAssets(String coverName, String videoName) {
        if (coverName != null) {
            try {
                storageService.deleteImage(coverName);
            } catch (Exception ex) {
                log.warn("Best-effort cleanup failed for uploaded cover '{}': {}",
                        coverName, SecretRedactor.redact(ex.getMessage()));
            }
        }
        if (videoName != null) {
            try {
                storageService.deleteVideo(videoName);
            } catch (Exception ex) {
                log.warn("Best-effort cleanup failed for uploaded video '{}': {}",
                        videoName, SecretRedactor.redact(ex.getMessage()));
            }
        }
    }

    private void cleanupUploadedSlides(List<String> uploadedFileNames) {
        for (String fileName : uploadedFileNames) {
            try {
                storageService.deleteImage(fileName);
            } catch (Exception cleanupEx) {
                log.warn("Best-effort cleanup failed for uploaded slide '{}': {}",
                        fileName, cleanupEx.getMessage());
            }
        }
    }

    private List<byte[]> validateAndReadPngFiles(List<MultipartFile> files) {
        List<byte[]> result = new ArrayList<>(files.size());
        for (int i = 0; i < files.size(); i++) {
            int slideNum = i + 1;
            MultipartFile file = files.get(i);
            if (file == null || file.isEmpty()) {
                throw new IllegalArgumentException("Slide " + slideNum + " file is empty.");
            }
            long maxImgBytes = maxImageUploadSize != null ? maxImageUploadSize.toBytes() : 15L * 1024 * 1024;
            if (file.getSize() > maxImgBytes) {
                throw new IllegalArgumentException(
                        "Slide " + slideNum + " exceeds the " + maxImgBytes + " byte image upload limit.");
            }
            String contentType = file.getContentType();
            if (contentType != null && !contentType.isBlank()
                    && !MediaType.IMAGE_PNG_VALUE.equalsIgnoreCase(contentType.trim())) {
                throw new IllegalArgumentException(
                        "Slide " + slideNum + " must be a PNG image (got content type '" + contentType + "').");
            }
            byte[] bytes;
            try {
                bytes = file.getBytes();
            } catch (IOException ex) {
                throw new IllegalArgumentException("Failed to read slide " + slideNum + " upload bytes.", ex);
            }
            if (!hasPngSignature(bytes)) {
                throw new IllegalArgumentException("Slide " + slideNum + " is not a valid PNG file.");
            }
            result.add(bytes);
        }
        return result;
    }

    private List<byte[]> validateAndReadSingleJpegFile(MultipartFile file, MediaFormat mediaFormat) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Uploaded file for " + mediaFormat.name() + " is empty.");
        }
        long maxImgBytes = maxImageUploadSize != null ? maxImageUploadSize.toBytes() : 15L * 1024 * 1024;
        if (file.getSize() > maxImgBytes) {
            throw new IllegalArgumentException(
                    mediaFormat.name() + " image exceeds the " + maxImgBytes + " byte upload limit.");
        }
        if (file.getSize() > MAX_STATIC_JPEG_BYTES) {
            throw new IllegalArgumentException(
                    mediaFormat.name() + " JPEG exceeds Instagram's 8 MB limit (" + file.getSize() + " bytes).");
        }
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()) {
            String normalizedType = contentType.trim().toLowerCase();
            if (!MediaType.IMAGE_JPEG_VALUE.equals(normalizedType) && !"image/jpg".equals(normalizedType)) {
                throw new IllegalArgumentException(
                        mediaFormat.name() + " upload must be a JPEG image (got content type '" + contentType + "').");
            }
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new IllegalArgumentException("Failed to read uploaded JPEG bytes.", ex);
        }
        if (!hasJpegSignature(bytes)) {
            throw new IllegalArgumentException(
                    mediaFormat.name() + " upload is not a valid JPEG file.");
        }
        if (bytes.length > MAX_STATIC_JPEG_BYTES) {
            throw new IllegalArgumentException(
                    mediaFormat.name() + " JPEG exceeds Instagram's 8 MB limit (" + bytes.length + " bytes).");
        }
        return List.of(bytes);
    }

    private static boolean hasJpegSignature(byte[] bytes) {
        return bytes != null && bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF;
    }

    private static boolean hasPngSignature(byte[] bytes) {
        if (bytes == null || bytes.length < PNG_SIGNATURE.length) {
            return false;
        }
        for (int i = 0; i < PNG_SIGNATURE.length; i++) {
            if (bytes[i] != PNG_SIGNATURE[i]) {
                return false;
            }
        }
        return true;
    }

    private static String normalizeHashtags(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String joined = Arrays.stream(raw.split("[\\s,]+"))
                .map(String::trim)
                .map(tag -> tag.replaceFirst("^#+", ""))
                .filter(tag -> !tag.isEmpty())
                .collect(Collectors.joining(","));
        return joined.isEmpty() ? null : joined;
    }

    private LocalDateTime parseStrictScheduledAt(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        try {
            return LocalDateTime.parse(trimmed);
        } catch (Exception ex) {
            throw new IllegalArgumentException(
                    "Invalid scheduledAt timestamp '" + trimmed
                            + "'. Use local ISO format without timezone offset (YYYY-MM-DDTHH:mm:ss).",
                    ex);
        }
    }

    private Job createInitialJob(GenerationRequest request, Long tenantId, ResolvedJobRouting routing) {
        var job = new Job(request.topic(), JobStatus.PENDING);
        job.setTenantId(tenantId);
        job.setBrandKitId(routing.brandKitId());
        job.setInstagramAccountId(routing.instagramAccountId());
        job.setMediaFormat(routing.mediaFormat());
        job.setAspectRatio(routing.aspectRatio());
        job.setPillar(request.pillar());
        job.setTone(request.tone());
        job.setTemplateName(request.templateName());
        job.setScheduledAt(parseTargetDate(request.targetDate()));
        if (MediaFormat.parseOrDefault(routing.mediaFormat()).isReel()) {
            String audioTrackId = (request.audioTrackId() != null && !request.audioTrackId().isBlank())
                    ? request.audioTrackId().trim()
                    : "none";
            job.setAudioTrackId(audioTrackId);
            job.setDurationSeconds(ReelStoryboardService.resolveTargetDurationSeconds(request.targetDurationSeconds()));
        }
        job = jobRepository.save(job);
        log.info("Created new job with ID: {} for topic: {} (tenantId={}, brandKitId={}, accountId={}, mediaFormat={}, aspectRatio={})",
                job.getId(), job.getTopic(), tenantId, routing.brandKitId(), routing.instagramAccountId(),
                routing.mediaFormat(), routing.aspectRatio());
        jobEventService.publish(job.getId(), JobStatus.PENDING, "Job queued");
        return job;
    }

    private Job executeJobPipeline(UUID jobId, GenerationRequest request) {
        Job job = getJob(jobId);
        MediaFormat requestedMediaFormat = MediaFormat.parseOrDefault(job.getMediaFormat());
        if (requestedMediaFormat.isReel()) {
            return executeFreshReelPipeline(job, request);
        }
        try {
            DeckFormat format = DeckFormat.parseOrDefault(request.deckFormat());
            updateJobStatus(job, JobStatus.GENERATING, format.isLegacy()
                    ? "Generating carousel content with AI + GitHub grounding"
                    : "Generating " + format.name() + " deck content with AI");
            var rawData = generateCarouselJSON(request);
            var data = format.isLegacy()
                    ? codeValidationService.sanitizeAndValidate(rawData, request.pillar(), format).data()
                    : rawData;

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
            MediaFormat mediaFormat = MediaFormat.parseOrDefault(job.getMediaFormat());
            boolean hasBrandKit = job.getBrandKitId() != null && !job.getBrandKitId().isBlank();
            var artifacts = mediaFormat.isStaticSingleFrame()
                    ? (hasBrandKit
                            ? renderingService.renderSingleFrameWithArtifacts(
                                    data, request.templateName(), request.pillar(), request.tone(),
                                    mediaFormat, job.getAspectRatio(), job.getBrandKitId(), job.getTenantId())
                            : renderingService.renderSingleFrameWithArtifacts(
                                    data, request.templateName(), request.pillar(), request.tone(),
                                    mediaFormat, job.getAspectRatio()))
                    : (hasBrandKit
                            ? renderingService.renderCarouselWithArtifacts(
                                    data, request.templateName(), request.pillar(), request.tone(), exportPdfEnabled,
                                    job.getBrandKitId(), job.getTenantId())
                            : renderingService.renderCarouselWithArtifacts(
                                    data, request.templateName(), request.pillar(), request.tone(), exportPdfEnabled));

            job.setImageUrls(artifacts.imageUrls());
            job.setPdfUrl(artifacts.pdfUrl());
            job.setQaScore(artifacts.qaScore());
            job.setQaNotes(artifacts.qaNotes());
            updateJobStatus(job, JobStatus.COMPLETED, "Carousel rendered successfully");
            Job saved = jobRepository.save(job);
            if (notificationService != null) {
                notificationService.notifyJobReady(saved);
            }
            return saved;

        } catch (Exception e) {
            String safeMessage = SecretRedactor.redact(e.getMessage());
            log.error("Error processing generation request for job ID: {}: {}", job.getId(), safeMessage);
            job.setErrorMessage(safeMessage);
            updateJobStatus(job, JobStatus.FAILED, safeMessage);
            if (notificationService != null) {
                notificationService.notifyJobFailed(job);
            }
            throw new RuntimeException("Failed to process generation request", e);
        }
    }

    private Job executeFreshReelPipeline(Job job, GenerationRequest request) {
        try {
            if (reelStoryboardService == null) {
                throw new IllegalStateException("ReelStoryboardService is not configured.");
            }
            updateJobStatus(job, JobStatus.GENERATING, "Generating REEL storyboard with AI");
            double targetDuration = ReelStoryboardService.resolveTargetDurationSeconds(request.targetDurationSeconds());
            String audioTrackId = (request.audioTrackId() != null && !request.audioTrackId().isBlank())
                    ? request.audioTrackId().trim()
                    : "none";
            ReelStoryboard storyboard = reelStoryboardService.generateFreshStoryboard(
                    request.topic(),
                    request.pillar(),
                    request.tone(),
                    targetDuration,
                    audioTrackId,
                    true);

            job.setCaption(storyboard.caption());
            if (storyboard.hashtags() != null && !storyboard.hashtags().isEmpty()) {
                job.setHashtags(String.join(",", storyboard.hashtags()));
            }
            job.setAudioTrackId(audioTrackId);
            job.setDurationSeconds(storyboard.totalDurationSeconds());
            jobRepository.save(job);

            return renderAndCompleteReel(job, storyboard, "FRESH");
        } catch (Exception e) {
            String safeMessage = SecretRedactor.redact(e.getMessage());
            log.error("Error processing REEL generation request for job ID: {}: {}", job.getId(), safeMessage);
            job.setErrorMessage(safeMessage);
            updateJobStatus(job, JobStatus.FAILED, safeMessage);
            if (notificationService != null) {
                notificationService.notifyJobFailed(job);
            }
            throw new RuntimeException("Failed to process REEL generation request", e);
        }
    }

    private Job executeReelRenderPipeline(UUID jobId, ReelStoryboard storyboard, String sourceKind) {
        Job job = getJob(jobId);
        try {
            return renderAndCompleteReel(job, storyboard, sourceKind);
        } catch (Exception e) {
            String safeMessage = SecretRedactor.redact(e.getMessage());
            log.error("Error rendering REEL job ID: {}: {}", job.getId(), safeMessage);
            job.setErrorMessage(safeMessage);
            updateJobStatus(job, JobStatus.FAILED, safeMessage);
            if (notificationService != null) {
                notificationService.notifyJobFailed(job);
            }
            throw new RuntimeException("Failed to render REEL job", e);
        }
    }

    private Job renderAndCompleteReel(Job job, ReelStoryboard storyboard, String sourceKind) {
        if (reelRenderingService == null) {
            throw new IllegalStateException("ReelRenderingService is not configured.");
        }
        updateJobStatus(job, JobStatus.RENDERING, "Rendering 9:16 REEL MP4 via video-renderer");
        ReelRenderingService.ReelRenderArtifacts artifacts = reelRenderingService.renderReel(
                storyboard,
                job.getTemplateName(),
                job.getPillar(),
                job.getTone(),
                job.getBrandKitId(),
                job.getTenantId(),
                sourceKind);
        job.setVideoUrl(artifacts.videoUrl());
        job.setCoverUrl(artifacts.coverUrl());
        job.setDurationSeconds(artifacts.durationSeconds());
        job.setVideoSizeBytes(artifacts.videoSizeBytes());
        job.setAudioTrackId(artifacts.audioTrackUsed());
        job.setReelSpecJson(artifacts.reelSpecJson());
        updateJobStatus(job, JobStatus.COMPLETED, "REEL rendered successfully");
        Job saved = jobRepository.save(job);
        if (notificationService != null) {
            notificationService.notifyJobReady(saved);
        }
        return saved;
    }

    private DeckFormat validateFormatAndSlideCount(GenerationRequest request) {
        DeckFormat format = DeckFormat.parseOrDefault(request != null ? request.deckFormat() : null);
        DeckFormat.resolveSlideCount(format, request != null ? request.slideCount() : null);
        return format;
    }

    public CarouselData generateCarouselJSON(final GenerationRequest request) {
        DeckFormat format = validateFormatAndSlideCount(request);
        int targetSlideCount = DeckFormat.resolveSlideCount(format, request.slideCount());
        var topic = request.topic();
        var pillar = request.pillar() != null ? request.pillar() : "Go Bites";
        var tone = request.tone() != null ? request.tone() : "educational";

        if (format.isNonRepo()) {
            return generateDynamicDeckJSON(topic, pillar, tone, format, targetSlideCount);
        }

        var outputConverter = new BeanOutputConverter<>(CarouselData.class);
        var schemaFormat = outputConverter.getFormat();

        Optional<GitHubMetadataService.GitHubRepoStats> ghStats = gitHubMetadataService.fetchRepoStats(topic);
        String githubContext = ghStats.map(GitHubMetadataService.GitHubRepoStats::toPromptContext).orElse("");

        log.info("Starting JSON generation for topic: {} (pillar={}, tone={}, deckFormat={}, githubGrounded={})",
                topic, pillar, tone, format.name(), ghStats.isPresent());

        var promptTemplate = new PromptTemplate(promptResource);
        var prompt = promptTemplate.create(Map.of(
                "topic", topic,
                "pillar", pillar,
                "tone", tone,
                "githubContext", githubContext,
                "format", schemaFormat));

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

    private CarouselData generateDynamicDeckJSON(
            String topic, String pillar, String tone, DeckFormat deckFormat, int targetSlideCount) {
        var outputConverter = new BeanOutputConverter<>(DynamicDeckPayload.class);
        var schemaFormat = outputConverter.getFormat();

        log.info("Starting dynamic deck JSON generation for topic: {} (pillar={}, tone={}, deckFormat={}, slideCount={}, githubGrounded=false)",
                topic, pillar, tone, deckFormat.name(), targetSlideCount);

        Resource dynamicPrompt = new ClassPathResource(deckFormat.promptPath());
        var promptTemplate = new PromptTemplate(dynamicPrompt);
        var prompt = promptTemplate.create(Map.of(
                "topic", topic,
                "pillar", pillar,
                "tone", tone,
                "slideCount", targetSlideCount,
                "format", schemaFormat));

        log.debug("Calling chat model for dynamic deck {}", deckFormat.name());
        var response = chatModel.call(prompt).getResult().getOutput().getText();

        DynamicDeckPayload payload;
        try {
            payload = outputConverter.convert(response);
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException(
                    "Deck format " + deckFormat.name() + " produced unsupported or invalid slides payload (expected "
                            + targetSlideCount + " slides): " + ex.getMessage(),
                    ex);
        }
        CarouselData rawData = payload != null ? payload.toCarouselData(topic) : null;
        return codeValidationService.sanitizeAndValidate(rawData, pillar, deckFormat).data();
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
            return OffsetDateTime.parse(targetDate)
                    .atZoneSameInstant(ZoneId.systemDefault())
                    .toLocalDateTime();
        } catch (Exception e) {
            try {
                return LocalDateTime.parse(targetDate);
            } catch (Exception ignored) {
                log.warn("Invalid targetDate '{}', ignoring schedule", targetDate);
                return null;
            }
        }
    }

    record ResolvedJobRouting(String brandKitId, UUID instagramAccountId, String mediaFormat, String aspectRatio) {
    }
}
