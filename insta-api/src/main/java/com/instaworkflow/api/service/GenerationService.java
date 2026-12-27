package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.DynamicDeckPayload;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.dto.RepurposeRequest;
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
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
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
            InstagramAccountRepository instagramAccountRepository) {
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
                    "'targetFormat' is required. Supported values: SINGLE_IMAGE, STORY.");
        }
        final MediaFormat targetFormat;
        try {
            targetFormat = MediaFormat.parseOrDefault(request.targetFormat());
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Invalid 'targetFormat' value '" + request.targetFormat().trim()
                            + "'. Supported values: SINGLE_IMAGE, STORY.");
        }
        if (!targetFormat.isStaticSingleFrame()) {
            throw new IllegalArgumentException(
                    "Invalid 'targetFormat' value '" + request.targetFormat().trim()
                            + "'. Supported values: SINGLE_IMAGE, STORY.");
        }

        String resolvedAspectRatio = MediaFormat.resolveAspectRatio(targetFormat, request.aspectRatio());
        LocalDateTime parsedScheduledAt = parseStrictScheduledAt(request.scheduledAt());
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

        RenderingService.RenderArtifacts artifacts = renderingService.renderSingleFrameWithArtifacts(
                selectedData,
                source.getTemplateName(),
                source.getPillar(),
                source.getTone(),
                targetFormat,
                resolvedAspectRatio);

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
        jobEventService.publish(
                saved.getId(),
                JobStatus.COMPLETED,
                "Repurposed slide " + slideIndex + " from job " + sourceJobId + " as " + targetFormat.name());
        log.info("Created repurposed job {} (sourceJobId={}, mediaFormat={}, aspectRatio={}, slideIndex={}, tenantId={}, accountId={})",
                saved.getId(), sourceJobId, targetFormat.name(), resolvedAspectRatio,
                slideIndex, targetTenantId, routing.instagramAccountId());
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
        long effectiveTenantId = tenantId != null ? tenantId : DEFAULT_TENANT_ID;
        // Validate format, aspect ratio, and account routing BEFORE reading/uploading files to avoid orphaned uploads on 400.
        ResolvedJobRouting routing = resolveRouting(brandKitId, instagramAccountId, mediaFormat, aspectRatio, effectiveTenantId);
        MediaFormat resolvedMediaFormat = MediaFormat.parseOrDefault(routing.mediaFormat());

        String cleanTopic = topic != null ? topic.trim() : "";
        if (cleanTopic.isEmpty()) {
            throw new IllegalArgumentException("Topic is required.");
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
        job = jobRepository.save(job);
        log.info("Created new job with ID: {} for topic: {} (tenantId={}, brandKitId={}, accountId={}, mediaFormat={}, aspectRatio={})",
                job.getId(), job.getTopic(), tenantId, routing.brandKitId(), routing.instagramAccountId(),
                routing.mediaFormat(), routing.aspectRatio());
        jobEventService.publish(job.getId(), JobStatus.PENDING, "Job queued");
        return job;
    }

    private Job executeJobPipeline(UUID jobId, GenerationRequest request) {
        Job job = getJob(jobId);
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
            var artifacts = mediaFormat.isStaticSingleFrame()
                    ? renderingService.renderSingleFrameWithArtifacts(
                            data, request.templateName(), request.pillar(), request.tone(),
                            mediaFormat, job.getAspectRatio())
                    : renderingService.renderCarouselWithArtifacts(
                            data, request.templateName(), request.pillar(), request.tone(), exportPdfEnabled);

            job.setImageUrls(artifacts.imageUrls());
            job.setPdfUrl(artifacts.pdfUrl());
            job.setQaScore(artifacts.qaScore());
            job.setQaNotes(artifacts.qaNotes());
            updateJobStatus(job, JobStatus.COMPLETED, "Carousel rendered successfully");
            Job saved = jobRepository.save(job);
            notificationService.notifyJobReady(saved);
            return saved;

        } catch (Exception e) {
            String safeMessage = SecretRedactor.redact(e.getMessage());
            log.error("Error processing generation request for job ID: {}: {}", job.getId(), safeMessage);
            job.setErrorMessage(safeMessage);
            updateJobStatus(job, JobStatus.FAILED, safeMessage);
            throw new RuntimeException("Failed to process generation request", e);
        }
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
