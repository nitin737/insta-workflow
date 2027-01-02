package com.instaworkflow.api.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.dto.autoqueue.AutoQueueScheduleResponse;
import com.instaworkflow.api.dto.autoqueue.AutoQueueSlotResponse;
import com.instaworkflow.api.dto.autoqueue.AutoQueueTopicResponse;
import com.instaworkflow.api.dto.autoqueue.CreateAutoQueueTopicsRequest;
import com.instaworkflow.api.dto.autoqueue.InventTopicsRequest;
import com.instaworkflow.api.dto.autoqueue.InventedTopicItem;
import com.instaworkflow.api.dto.autoqueue.PatchAutoQueueTopicRequest;
import com.instaworkflow.api.dto.autoqueue.RotationEntry;
import com.instaworkflow.api.dto.autoqueue.UpsertAutoQueueScheduleRequest;
import com.instaworkflow.api.entity.AutoQueueSchedule;
import com.instaworkflow.api.entity.AutoQueueSlot;
import com.instaworkflow.api.entity.AutoQueueSlotState;
import com.instaworkflow.api.entity.AutoQueueSourceKind;
import com.instaworkflow.api.entity.AutoQueueTopic;
import com.instaworkflow.api.entity.AutoQueueTopicSource;
import com.instaworkflow.api.entity.AutoQueueTopicStatus;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.AutoQueueScheduleRepository;
import com.instaworkflow.api.repository.AutoQueueSlotRepository;
import com.instaworkflow.api.repository.AutoQueueTopicRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AutoQueueService {

    private static final Logger log = LoggerFactory.getLogger(AutoQueueService.class);
    public static final long DEFAULT_TENANT_ID = 1L;
    public static final String DEFAULT_TIMEZONE = "Asia/Kolkata";
    public static final String DEFAULT_GENERATE_AT = "20:00";
    public static final List<String> DEFAULT_SLOT_TIMES = List.of("09:00", "18:00");
    public static final int MAX_SLOT_TIMES = 6;
    private static final DateTimeFormatter HH_MM_FORMATTER = DateTimeFormatter.ofPattern("HH:mm")
            .withResolverStyle(ResolverStyle.STRICT);

    private final AutoQueueScheduleRepository scheduleRepository;
    private final AutoQueueTopicRepository topicRepository;
    private final AutoQueueSlotRepository slotRepository;
    private final InstagramAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final JobRepository jobRepository;
    private final ThreadsAccountRepository threadsAccountRepository;
    private final GenerationService generationService;
    private final GitHubMetadataService gitHubMetadataService;
    private final AutoQueueTopicInventionService topicInventionService;
    private final NotificationService notificationService;
    private final InstagramProperties instagramProperties;
    private final Clock clock;
    private final long interJobDelayMs;
    private final Executor workerExecutor;
    private final ExecutorService ownedExecutorService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public AutoQueueService(
            AutoQueueScheduleRepository scheduleRepository,
            AutoQueueTopicRepository topicRepository,
            AutoQueueSlotRepository slotRepository,
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsAccountRepository threadsAccountRepository,
            GenerationService generationService,
            GitHubMetadataService gitHubMetadataService,
            AutoQueueTopicInventionService topicInventionService,
            NotificationService notificationService,
            InstagramProperties instagramProperties,
            Clock clock,
            @Value("${app.auto-queue.inter-job-delay-ms:5000}") long interJobDelayMs) {
        this.scheduleRepository = scheduleRepository;
        this.topicRepository = topicRepository;
        this.slotRepository = slotRepository;
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.jobRepository = jobRepository;
        this.threadsAccountRepository = threadsAccountRepository;
        this.generationService = generationService;
        this.gitHubMetadataService = gitHubMetadataService;
        this.topicInventionService = topicInventionService;
        this.notificationService = notificationService;
        this.instagramProperties = instagramProperties;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.interJobDelayMs = Math.max(0L, interJobDelayMs);
        this.ownedExecutorService = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "auto-queue-worker");
            t.setDaemon(true);
            return t;
        });
        this.workerExecutor = this.ownedExecutorService;
    }

    public AutoQueueService(
            AutoQueueScheduleRepository scheduleRepository,
            AutoQueueTopicRepository topicRepository,
            AutoQueueSlotRepository slotRepository,
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            GenerationService generationService,
            GitHubMetadataService gitHubMetadataService,
            AutoQueueTopicInventionService topicInventionService,
            NotificationService notificationService,
            InstagramProperties instagramProperties,
            Clock clock,
            long interJobDelayMs,
            Executor workerExecutor) {
        this(
                scheduleRepository,
                topicRepository,
                slotRepository,
                accountRepository,
                brandKitRepository,
                jobRepository,
                null,
                generationService,
                gitHubMetadataService,
                topicInventionService,
                notificationService,
                instagramProperties,
                clock,
                interJobDelayMs,
                workerExecutor);
    }

    public AutoQueueService(
            AutoQueueScheduleRepository scheduleRepository,
            AutoQueueTopicRepository topicRepository,
            AutoQueueSlotRepository slotRepository,
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsAccountRepository threadsAccountRepository,
            GenerationService generationService,
            GitHubMetadataService gitHubMetadataService,
            AutoQueueTopicInventionService topicInventionService,
            NotificationService notificationService,
            InstagramProperties instagramProperties,
            Clock clock,
            long interJobDelayMs,
            Executor workerExecutor) {
        this.scheduleRepository = scheduleRepository;
        this.topicRepository = topicRepository;
        this.slotRepository = slotRepository;
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.jobRepository = jobRepository;
        this.threadsAccountRepository = threadsAccountRepository;
        this.generationService = generationService;
        this.gitHubMetadataService = gitHubMetadataService;
        this.topicInventionService = topicInventionService;
        this.notificationService = notificationService;
        this.instagramProperties = instagramProperties;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.interJobDelayMs = Math.max(0L, interJobDelayMs);
        this.ownedExecutorService = null;
        this.workerExecutor = workerExecutor != null ? workerExecutor : Runnable::run;
    }

    @PreDestroy
    public void shutdown() {
        if (ownedExecutorService != null) {
            ownedExecutorService.shutdownNow();
        }
    }

    // -------------------------------------------------------------------------
    // Schedules
    // -------------------------------------------------------------------------

    public List<AutoQueueScheduleResponse> listSchedules() {
        Map<UUID, InstagramAccount> accountsById = accountRepository
                .findByTenantIdOrderByHandleAsc(DEFAULT_TENANT_ID)
                .stream()
                .collect(Collectors.toMap(InstagramAccount::getId, Function.identity()));
        Instant now = Instant.now(clock);
        return scheduleRepository.findByTenantIdOrderByCreatedAtAsc(DEFAULT_TENANT_ID)
                .stream()
                .map(s -> toScheduleResponse(s, accountsById.get(s.getInstagramAccountId()), now))
                .toList();
    }

    public AutoQueueScheduleResponse upsertSchedule(UUID instagramAccountId, UpsertAutoQueueScheduleRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        InstagramAccount account = accountRepository.findByIdAndTenantId(instagramAccountId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Instagram account '" + instagramAccountId + "' was not found."));

        String brandKitId = normalizeOptional(req.brandKitId());
        if (brandKitId != null) {
            BrandKitEntity kit = brandKitRepository.findByIdAndTenantId(brandKitId, DEFAULT_TENANT_ID)
                    .orElseThrow(() -> new IllegalArgumentException("Brand Kit '" + brandKitId + "' was not found."));
            if (kit.getInstagramAccountId() != null && !kit.getInstagramAccountId().equals(instagramAccountId)) {
                throw new IllegalArgumentException(
                        "Brand Kit '" + brandKitId + "' is linked to a different Instagram account.");
            }
        }

        if (req.threadsAccountId() != null && threadsAccountRepository != null
                && threadsAccountRepository.findByIdAndTenantId(req.threadsAccountId(), DEFAULT_TENANT_ID).isEmpty()) {
            throw new IllegalArgumentException("Threads account '" + req.threadsAccountId() + "' was not found.");
        }

        String timezone = (req.timezone() == null || req.timezone().isBlank())
                ? DEFAULT_TIMEZONE
                : req.timezone().trim();
        parseZoneId(timezone);

        String generateAtTime = (req.generateAtTime() == null || req.generateAtTime().isBlank())
                ? DEFAULT_GENERATE_AT
                : req.generateAtTime().trim();
        parseLocalTimeStrict(generateAtTime, "generateAtTime");

        List<String> slotTimes = normalizeAndValidateSlotTimes(
                req.slotTimes() == null || req.slotTimes().isEmpty() ? DEFAULT_SLOT_TIMES : req.slotTimes());
        List<RotationEntry> rotation = normalizeAndValidateRotation(req.rotation());

        Instant now = Instant.now(clock);
        AutoQueueSchedule schedule = scheduleRepository
                .findByTenantIdAndInstagramAccountId(DEFAULT_TENANT_ID, instagramAccountId)
                .orElseGet(() -> {
                    AutoQueueSchedule fresh = new AutoQueueSchedule();
                    fresh.setId(UUID.randomUUID());
                    fresh.setTenantId(DEFAULT_TENANT_ID);
                    fresh.setInstagramAccountId(instagramAccountId);
                    fresh.setCreatedAt(now);
                    return fresh;
                });

        schedule.setBrandKitId(brandKitId);
        schedule.setEnabled(req.enabled() != null ? req.enabled() : schedule.isEnabled());
        boolean nextCrossPost = req.autoCrossPostToThreads() != null
                ? req.autoCrossPostToThreads()
                : schedule.isAutoCrossPostToThreads();
        schedule.setAutoCrossPostToThreads(nextCrossPost);
        if (!nextCrossPost) {
            schedule.setThreadsAccountId(null);
        } else if (req.autoCrossPostToThreads() != null || req.threadsAccountId() != null) {
            schedule.setThreadsAccountId(req.threadsAccountId());
        }
        schedule.setTimezone(timezone);
        schedule.setSlotTimesJson(writeJson(slotTimes));
        schedule.setGenerateAtTime(generateAtTime);
        schedule.setRotationJson(writeJson(rotation));
        if (req.rotationCursor() != null) {
            if (req.rotationCursor() < 0) {
                throw new IllegalArgumentException("'rotationCursor' must be >= 0.");
            }
            schedule.setRotationCursor(req.rotationCursor() % rotation.size());
        } else {
            schedule.setRotationCursor(Math.floorMod(schedule.getRotationCursor(), rotation.size()));
        }
        schedule.setUpdatedAt(now);

        AutoQueueSchedule saved = scheduleRepository.save(schedule);
        return toScheduleResponse(saved, account, now);
    }

    public AutoQueueScheduleResponse setScheduleEnabled(UUID instagramAccountId, Boolean enabled) {
        if (enabled == null) {
            throw new IllegalArgumentException("'enabled' boolean is required.");
        }
        InstagramAccount account = accountRepository.findByIdAndTenantId(instagramAccountId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Instagram account '" + instagramAccountId + "' was not found."));
        AutoQueueSchedule schedule = scheduleRepository
                .findByTenantIdAndInstagramAccountId(DEFAULT_TENANT_ID, instagramAccountId)
                .orElseThrow(() -> new NoSuchElementException(
                        "No Auto-Queue schedule configured for Instagram account '" + instagramAccountId + "'."));
        Instant now = Instant.now(clock);
        schedule.setEnabled(enabled);
        schedule.setUpdatedAt(now);
        return toScheduleResponse(scheduleRepository.save(schedule), account, now);
    }

    // -------------------------------------------------------------------------
    // Topics (Backlog)
    // -------------------------------------------------------------------------

    public List<AutoQueueTopicResponse> listTopics(String rawStatus, String rawDeckFormat, UUID instagramAccountId) {
        AutoQueueTopicStatus status = null;
        if (rawStatus != null && !rawStatus.isBlank()) {
            try {
                status = AutoQueueTopicStatus.valueOf(rawStatus.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Invalid 'status' value '" + rawStatus.trim() + "'. Supported: PENDING, USED, SKIPPED.");
            }
        }
        String deckFormat = null;
        if (rawDeckFormat != null && !rawDeckFormat.isBlank()) {
            deckFormat = DeckFormat.parseOrDefault(rawDeckFormat).name();
        }
        return topicRepository.searchTopics(DEFAULT_TENANT_ID, status, deckFormat, instagramAccountId)
                .stream()
                .map(this::toTopicResponse)
                .toList();
    }

    public List<AutoQueueTopicResponse> createTopics(CreateAutoQueueTopicsRequest req) {
        if (req == null || req.items() == null || req.items().isEmpty()) {
            throw new IllegalArgumentException("'items' must contain at least 1 topic.");
        }
        if (req.instagramAccountId() != null) {
            ensureAccountExists(req.instagramAccountId());
        }
        int nextSort = topicRepository.findMaxSortOrder(DEFAULT_TENANT_ID) + 1;
        Instant now = Instant.now(clock);
        List<AutoQueueTopicResponse> created = new ArrayList<>();
        Set<String> batchSeen = new LinkedHashSet<>();

        for (CreateAutoQueueTopicsRequest.TopicItemInput item : req.items()) {
            if (item == null) {
                continue;
            }
            String cleanTopic = AutoQueueTopicInventionService.sanitizeTopic(item.topic());
            if (cleanTopic.isEmpty()) {
                throw new IllegalArgumentException("Each topic must be non-blank.");
            }
            String key = cleanTopic.toLowerCase(Locale.ROOT);
            if (!batchSeen.add(key)) {
                continue;
            }
            if (topicRepository.existsByTenantIdAndTopicIgnoreCase(DEFAULT_TENANT_ID, cleanTopic)) {
                continue;
            }

            UUID accountId = item.instagramAccountId() != null ? item.instagramAccountId() : req.instagramAccountId();
            if (accountId != null) {
                ensureAccountExists(accountId);
            }
            DeckFormat format = DeckFormat.parseOrDefault(
                    firstNonBlank(item.deckFormat(), req.deckFormat(), DeckFormat.TUTORIAL.name()));
            Integer requestedSlides = item.slideCount() != null ? item.slideCount() : req.slideCount();
            Integer resolvedSlides = format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, requestedSlides);
            String pillar = normalizeOptional(firstNonBlank(item.pillar(), req.pillar()));
            String tone = normalizeOptional(firstNonBlank(item.tone(), req.tone()));
            AutoQueueTopicSource source = parseTopicSource(firstNonBlank(item.source(), req.source(), "MANUAL"));

            AutoQueueTopic entity = new AutoQueueTopic();
            entity.setId(UUID.randomUUID());
            entity.setTenantId(DEFAULT_TENANT_ID);
            entity.setInstagramAccountId(accountId);
            entity.setTopic(cleanTopic);
            entity.setPillar(pillar);
            entity.setTone(tone);
            entity.setDeckFormat(format.name());
            entity.setSlideCount(resolvedSlides);
            entity.setStatus(AutoQueueTopicStatus.PENDING);
            entity.setSortOrder(nextSort++);
            entity.setSource(source);
            entity.setCreatedAt(now);
            entity.setUpdatedAt(now);
            created.add(toTopicResponse(topicRepository.save(entity)));
        }
        return created;
    }

    public AutoQueueTopicResponse patchTopic(UUID topicId, PatchAutoQueueTopicRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        AutoQueueTopic entity = topicRepository.findByIdAndTenantId(topicId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Topic '" + topicId + "' was not found."));
        if (req.topic() != null) {
            String cleaned = AutoQueueTopicInventionService.sanitizeTopic(req.topic());
            if (cleaned.isEmpty()) {
                throw new IllegalArgumentException("'topic' cannot be blank.");
            }
            entity.setTopic(cleaned);
        }
        if (req.pillar() != null) {
            entity.setPillar(normalizeOptional(req.pillar()));
        }
        if (req.tone() != null) {
            entity.setTone(normalizeOptional(req.tone()));
        }
        if (req.deckFormat() != null) {
            DeckFormat format = DeckFormat.parseOrDefault(req.deckFormat());
            entity.setDeckFormat(format.name());
            entity.setSlideCount(format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, entity.getSlideCount()));
        }
        if (req.slideCount() != null) {
            DeckFormat format = DeckFormat.parseOrDefault(entity.getDeckFormat());
            entity.setSlideCount(format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, req.slideCount()));
        }
        if (req.status() != null && !req.status().isBlank()) {
            try {
                entity.setStatus(AutoQueueTopicStatus.valueOf(req.status().trim().toUpperCase(Locale.ROOT)));
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Invalid 'status' value '" + req.status().trim() + "'.");
            }
        }
        if (req.sortOrder() != null) {
            entity.setSortOrder(req.sortOrder());
        }
        entity.setUpdatedAt(Instant.now(clock));
        return toTopicResponse(topicRepository.save(entity));
    }

    public void deleteTopic(UUID topicId) {
        AutoQueueTopic entity = topicRepository.findByIdAndTenantId(topicId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Topic '" + topicId + "' was not found."));
        topicRepository.delete(entity);
    }

    /**
     * Explicit, button-click-only Gemini topic invention endpoint handler.
     */
    public List<InventedTopicItem> inventTopics(InventTopicsRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        DeckFormat format = DeckFormat.parseOrDefault(firstNonBlank(req.deckFormat(), DeckFormat.TUTORIAL.name()));
        int count = req.count() != null ? req.count() : 3;
        int resolvedSlides = format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, req.slideCount());
        String pillar = firstNonBlank(req.pillar(), "Go Bites");
        String tone = firstNonBlank(req.tone(), "educational");
        boolean persist = req.persist() == null || req.persist();
        if (req.instagramAccountId() != null) {
            ensureAccountExists(req.instagramAccountId());
        }

        List<String> exclusions = collectExclusionTopics();
        List<String> invented = topicInventionService.inventTopics(format, pillar, tone, count, exclusions);

        List<InventedTopicItem> results = new ArrayList<>(invented.size());
        int nextSort = persist ? topicRepository.findMaxSortOrder(DEFAULT_TENANT_ID) + 1 : 0;
        Instant now = Instant.now(clock);
        for (String topic : invented) {
            UUID savedId = null;
            if (persist) {
                AutoQueueTopic entity = new AutoQueueTopic();
                entity.setId(UUID.randomUUID());
                entity.setTenantId(DEFAULT_TENANT_ID);
                entity.setInstagramAccountId(req.instagramAccountId());
                entity.setTopic(topic);
                entity.setPillar(pillar);
                entity.setTone(tone);
                entity.setDeckFormat(format.name());
                entity.setSlideCount(resolvedSlides);
                entity.setStatus(AutoQueueTopicStatus.PENDING);
                entity.setSortOrder(nextSort++);
                entity.setSource(AutoQueueTopicSource.GEMINI_INVENTED);
                entity.setCreatedAt(now);
                entity.setUpdatedAt(now);
                savedId = topicRepository.save(entity).getId();
            }
            results.add(new InventedTopicItem(topic, pillar, tone, format.name(), resolvedSlides, savedId));
        }
        return results;
    }

    // -------------------------------------------------------------------------
    // Slots & Scheduling
    // -------------------------------------------------------------------------

    public List<AutoQueueSlotResponse> listSlots(Instant from, Instant to, UUID instagramAccountId) {
        List<AutoQueueSlot> slots = slotRepository.findInDateRange(DEFAULT_TENANT_ID, from, to, instagramAccountId);
        if (slots.isEmpty()) {
            return List.of();
        }
        Map<UUID, InstagramAccount> accountsById = accountRepository
                .findByTenantIdOrderByHandleAsc(DEFAULT_TENANT_ID)
                .stream()
                .collect(Collectors.toMap(InstagramAccount::getId, Function.identity()));
        List<UUID> jobIds = slots.stream()
                .map(AutoQueueSlot::getJobId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, Job> jobsById = jobIds.isEmpty()
                ? Map.of()
                : jobRepository.findAllById(jobIds).stream().collect(Collectors.toMap(Job::getId, Function.identity()));
        boolean dryRun = instagramProperties.isDryRun();
        Instant now = Instant.now(clock);
        return slots.stream()
                .map(s -> toSlotResponse(
                        s,
                        accountsById.get(s.getInstagramAccountId()),
                        s.getJobId() != null ? jobsById.get(s.getJobId()) : null,
                        dryRun,
                        now))
                .toList();
    }

    /**
     * Called by {@link AutoQueueScheduler} every minute when both
     * {@code SCHEDULING_ENABLED=true} and {@code AUTO_QUEUE_ENABLED=true}.
     */
    public int processDueSchedules() {
        Instant now = Instant.now(clock);
        List<AutoQueueSchedule> enabledSchedules = scheduleRepository.findByTenantIdAndEnabledTrue(DEFAULT_TENANT_ID);
        List<PendingSlotTask> tasksToRun = new ArrayList<>();

        for (AutoQueueSchedule schedule : enabledSchedules) {
            ZoneId zone = parseZoneId(schedule.getTimezone());
            ZonedDateTime nowLocal = now.atZone(zone);
            LocalTime generateAt = parseLocalTimeStrict(schedule.getGenerateAtTime(), "generateAtTime");
            if (nowLocal.toLocalTime().isBefore(generateAt)) {
                continue;
            }
            LocalDate targetDate = nowLocal.toLocalDate().plusDays(1);
            tasksToRun.addAll(reserveSlotsForDate(schedule, targetDate, now));
        }

        if (!tasksToRun.isEmpty()) {
            enqueueSequential(tasksToRun);
        }
        return tasksToRun.size();
    }

    public List<AutoQueueSlotResponse> triggerScheduleForDate(UUID instagramAccountId, LocalDate explicitDate) {
        InstagramAccount account = accountRepository.findByIdAndTenantId(instagramAccountId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Instagram account '" + instagramAccountId + "' was not found."));
        AutoQueueSchedule schedule = scheduleRepository
                .findByTenantIdAndInstagramAccountId(DEFAULT_TENANT_ID, instagramAccountId)
                .orElseThrow(() -> new NoSuchElementException(
                        "No Auto-Queue schedule configured for Instagram account '" + instagramAccountId + "'."));
        ZoneId zone = parseZoneId(schedule.getTimezone());
        Instant now = Instant.now(clock);
        LocalDate targetDate = explicitDate != null ? explicitDate : now.atZone(zone).toLocalDate().plusDays(1);
        List<PendingSlotTask> reserved = reserveSlotsForDate(schedule, targetDate, now);
        if (!reserved.isEmpty()) {
            enqueueSequential(reserved);
        }
        Instant dayStart = targetDate.atStartOfDay(zone).toInstant();
        Instant dayEnd = targetDate.plusDays(1).atStartOfDay(zone).toInstant();
        return listSlots(dayStart, dayEnd, account.getId());
    }

    public AutoQueueSlotResponse skipSlot(UUID slotId) {
        AutoQueueSlot slot = slotRepository.findByIdAndTenantId(slotId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Auto-Queue slot '" + slotId + "' was not found."));
        ensureSlotCanBeModified(slotId, slot, "skipping");
        slot.setSlotState(AutoQueueSlotState.SKIPPED);
        slot.setErrorCode(null);
        slot.setErrorMessage(null);
        slot.setUpdatedAt(Instant.now(clock));
        AutoQueueSlot saved = slotRepository.save(slot);
        return hydrateSingleSlot(saved);
    }

    public AutoQueueSlotResponse regenerateSlot(UUID slotId) {
        AutoQueueSlot slot = slotRepository.findByIdAndTenantId(slotId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Auto-Queue slot '" + slotId + "' was not found."));
        ensureSlotCanBeModified(slotId, slot, "regenerating");
        AutoQueueSchedule schedule = scheduleRepository.findByIdAndTenantId(slot.getScheduleId(), DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Schedule for slot '" + slotId + "' was not found."));
        Instant now = Instant.now(clock);
        slot.setSlotState(AutoQueueSlotState.QUEUED);
        slot.setErrorCode(null);
        slot.setErrorMessage(null);
        slot.setJobId(null);
        slot.setUpdatedAt(now);
        AutoQueueSlot saved = slotRepository.save(slot);
        RotationEntry entry = new RotationEntry(
                firstNonBlank(saved.getPillar(), "Go Bites"),
                firstNonBlank(saved.getTone(), "educational"),
                firstNonBlank(saved.getDeckFormat(), DeckFormat.REPO_CARD_LEGACY.name()),
                saved.getSlideCount());
        enqueueSequential(List.of(new PendingSlotTask(saved.getId(), schedule.getId(), entry, null, true)));
        AutoQueueSlot latest = slotRepository.findByIdAndTenantId(saved.getId(), DEFAULT_TENANT_ID).orElse(saved);
        return hydrateSingleSlot(latest);
    }

    private void ensureSlotCanBeModified(UUID slotId, AutoQueueSlot slot, String actionVerb) {
        if (slot.getJobId() == null) {
            return;
        }
        Optional<Job> existingJob = jobRepository.findById(slot.getJobId());
        if (existingJob.isEmpty()) {
            return;
        }
        JobStatus status = existingJob.get().getStatus();
        if (status == JobStatus.APPROVED
                || status == JobStatus.PUBLISHING
                || status == JobStatus.PUBLISHED) {
            throw new IllegalStateException(
                    "Slot '" + slotId + "' has a linked job in status " + status
                            + ". Manage or cancel it in Publish Queue before " + actionVerb + ".");
        }
    }

    /**
     * Explicit, button-click-only Gemini topic invention + immediate slot generation.
     * Preserves the slot's exact {@code scheduledAt}.
     */
    public AutoQueueSlotResponse inventAndGenerateForSlot(UUID slotId) {
        AutoQueueSlot slot = slotRepository.findByIdAndTenantId(slotId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Auto-Queue slot '" + slotId + "' was not found."));
        if (slot.getJobId() != null) {
            Optional<Job> existingJob = jobRepository.findById(slot.getJobId());
            if (existingJob.isPresent() && existingJob.get().getStatus() != JobStatus.FAILED) {
                throw new IllegalStateException(
                        "Slot '" + slotId + "' already has an active job (" + existingJob.get().getStatus() + ").");
            }
        }
        AutoQueueSchedule schedule = scheduleRepository.findByIdAndTenantId(slot.getScheduleId(), DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Schedule for slot '" + slotId + "' was not found."));

        DeckFormat format = DeckFormat.parseOrDefault(firstNonBlank(slot.getDeckFormat(), DeckFormat.TUTORIAL.name()));
        String pillar = firstNonBlank(slot.getPillar(), "Go Bites");
        String tone = firstNonBlank(slot.getTone(), "educational");
        int resolvedSlides = format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, slot.getSlideCount());

        // Synchronous call so Gemini 429 propagates cleanly as HTTP 429 + Retry-After to the button click.
        List<String> invented = topicInventionService.inventTopics(
                format, pillar, tone, 1, collectExclusionTopics());
        String chosenTopic = invented.get(0);

        Instant now = Instant.now(clock);
        AutoQueueTopic topicEntity = new AutoQueueTopic();
        topicEntity.setId(UUID.randomUUID());
        topicEntity.setTenantId(DEFAULT_TENANT_ID);
        topicEntity.setInstagramAccountId(slot.getInstagramAccountId());
        topicEntity.setTopic(chosenTopic);
        topicEntity.setPillar(pillar);
        topicEntity.setTone(tone);
        topicEntity.setDeckFormat(format.name());
        topicEntity.setSlideCount(resolvedSlides);
        topicEntity.setStatus(AutoQueueTopicStatus.USED);
        topicEntity.setSortOrder(topicRepository.findMaxSortOrder(DEFAULT_TENANT_ID) + 1);
        topicEntity.setSource(AutoQueueTopicSource.GEMINI_INVENTED);
        topicEntity.setCreatedAt(now);
        topicEntity.setUpdatedAt(now);
        AutoQueueTopic savedTopic = topicRepository.save(topicEntity);

        slot.setSlotState(AutoQueueSlotState.QUEUED);
        slot.setSourceKind(AutoQueueSourceKind.GEMINI_INVENTED);
        slot.setErrorCode(null);
        slot.setErrorMessage(null);
        slot.setJobId(null);
        slot.setUpdatedAt(now);
        AutoQueueSlot savedSlot = slotRepository.save(slot);

        RotationEntry entry = new RotationEntry(pillar, tone, format.name(), resolvedSlides);
        enqueueSequential(List.of(new PendingSlotTask(
                savedSlot.getId(), schedule.getId(), entry, savedTopic, false)));
        AutoQueueSlot latest = slotRepository.findByIdAndTenantId(savedSlot.getId(), DEFAULT_TENANT_ID).orElse(savedSlot);
        return hydrateSingleSlot(latest);
    }

    // -------------------------------------------------------------------------
    // Internal scheduling & sequential worker
    // -------------------------------------------------------------------------

    List<PendingSlotTask> reserveSlotsForDate(AutoQueueSchedule schedule, LocalDate targetDate, Instant now) {
        ZoneId zone = parseZoneId(schedule.getTimezone());
        List<String> slotTimes = readSlotTimes(schedule.getSlotTimesJson());
        List<RotationEntry> rotation = readRotation(schedule.getRotationJson());
        if (rotation.isEmpty() || slotTimes.isEmpty()) {
            return List.of();
        }
        String zoneLabel = formatZoneShortLabel(zone);
        List<PendingSlotTask> tasks = new ArrayList<>();
        int cursor = Math.floorMod(schedule.getRotationCursor(), rotation.size());
        boolean cursorAdvanced = false;

        for (String rawTime : slotTimes) {
            LocalTime slotTime = parseLocalTimeStrict(rawTime, "slotTimes");
            Instant scheduledAt = targetDate.atTime(slotTime).atZone(zone).toInstant();
            if (!scheduledAt.isAfter(now)) {
                continue;
            }
            if (slotRepository.existsByTenantIdAndInstagramAccountIdAndScheduledAt(
                    DEFAULT_TENANT_ID, schedule.getInstagramAccountId(), scheduledAt)) {
                continue;
            }

            RotationEntry entry = rotation.get(cursor);
            AutoQueueSlot slot = new AutoQueueSlot();
            slot.setId(UUID.randomUUID());
            slot.setTenantId(DEFAULT_TENANT_ID);
            slot.setScheduleId(schedule.getId());
            slot.setInstagramAccountId(schedule.getInstagramAccountId());
            slot.setScheduledAt(scheduledAt);
            slot.setSlotLabel(rawTime + " " + zoneLabel);
            slot.setSlotState(AutoQueueSlotState.QUEUED);
            slot.setDeckFormat(DeckFormat.parseOrDefault(entry.deckFormat()).name());
            slot.setPillar(entry.pillar());
            slot.setTone(entry.tone());
            slot.setSlideCount(entry.slideCount());
            slot.setRotationIndex(cursor);
            slot.setCreatedAt(now);
            slot.setUpdatedAt(now);

            try {
                AutoQueueSlot saved = slotRepository.saveAndFlush(slot);
                cursor = (cursor + 1) % rotation.size();
                cursorAdvanced = true;
                tasks.add(new PendingSlotTask(saved.getId(), schedule.getId(), entry, null, false));
            } catch (DataIntegrityViolationException ex) {
                log.debug("Skipping already-reserved slot for account {} at {}",
                        schedule.getInstagramAccountId(), scheduledAt);
            }
        }

        if (cursorAdvanced) {
            schedule.setRotationCursor(cursor);
            schedule.setUpdatedAt(now);
            scheduleRepository.save(schedule);
        }
        return tasks;
    }

    private void enqueueSequential(List<PendingSlotTask> tasks) {
        workerExecutor.execute(() -> {
            for (int i = 0; i < tasks.size(); i++) {
                executeSlotTask(tasks.get(i));
                if (interJobDelayMs > 0 && i < tasks.size() - 1) {
                    try {
                        Thread.sleep(interJobDelayMs);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
        });
    }

    void executeSlotTask(PendingSlotTask task) {
        AutoQueueSlot slot = slotRepository.findByIdAndTenantId(task.slotId(), DEFAULT_TENANT_ID).orElse(null);
        if (slot == null || slot.getSlotState() == AutoQueueSlotState.SKIPPED) {
            return;
        }
        AutoQueueSchedule schedule = scheduleRepository.findByIdAndTenantId(task.scheduleId(), DEFAULT_TENANT_ID).orElse(null);
        if (schedule == null) {
            return;
        }
        InstagramAccount account = accountRepository.findByIdAndTenantId(slot.getInstagramAccountId(), DEFAULT_TENANT_ID).orElse(null);
        String accountHandle = account != null ? account.getHandle() : slot.getInstagramAccountId().toString();

        DeckFormat format = DeckFormat.parseOrDefault(task.entry().deckFormat());
        String pillar = firstNonBlank(task.entry().pillar(), "Go Bites");
        String tone = firstNonBlank(task.entry().tone(), "educational");
        int slideCount = format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, task.entry().slideCount());

        String topic;
        AutoQueueTopic claimedTopic = task.preClaimedTopic();
        AutoQueueSourceKind sourceKind;

        if (claimedTopic != null) {
            topic = claimedTopic.getTopic();
            sourceKind = AutoQueueSourceKind.GEMINI_INVENTED;
        } else {
            Optional<AutoQueueTopic> backlogTopic = claimNextPendingTopic(format, slot.getInstagramAccountId());
            if (backlogTopic.isPresent()) {
                claimedTopic = backlogTopic.get();
                topic = claimedTopic.getTopic();
                pillar = firstNonBlank(claimedTopic.getPillar(), pillar);
                tone = firstNonBlank(claimedTopic.getTone(), tone);
                if (!format.isLegacy() && claimedTopic.getSlideCount() != null) {
                    slideCount = DeckFormat.resolveSlideCount(format, claimedTopic.getSlideCount());
                }
                sourceKind = task.manualReplace() ? AutoQueueSourceKind.MANUAL_REPLACE : AutoQueueSourceKind.TOPIC_BACKLOG;
            } else if (format.isLegacy()) {
                try {
                    Optional<String> discovered = discoverUncoveredRepo(pillar, slot.getInstagramAccountId());
                    if (discovered.isEmpty()) {
                        markSlotError(slot, accountHandle, "NO_TOPIC",
                                "No uncovered trending GitHub repos found for pillar '" + pillar + "'. Add a repo topic or click 'Invent Topic & Generate'.");
                        return;
                    }
                    topic = discovered.get();
                    sourceKind = task.manualReplace() ? AutoQueueSourceKind.MANUAL_REPLACE : AutoQueueSourceKind.GITHUB_DISCOVERY;
                } catch (GitHubMetadataService.DiscoveryDisabledException | GitHubMetadataService.DiscoverySearchException ex) {
                    markSlotError(slot, accountHandle, "DISCOVERY_FAILED",
                            SecretRedactor.redact(ex.getMessage()));
                    return;
                }
            } else {
                markSlotError(slot, accountHandle, "NO_TOPIC",
                        "No PENDING topic in backlog for " + format.name() + ". Add topics or click 'Invent Topic & Generate'.");
                return;
            }
        }

        Instant now = Instant.now(clock);
        slot.setSourceKind(sourceKind);
        slot.setPillar(pillar);
        slot.setTone(tone);
        slot.setSlideCount(slideCount);
        slot.setUpdatedAt(now);
        slotRepository.save(slot);

        GenerationRequest genRequest = GenerationRequest.builder()
                .topic(topic)
                .pillar(pillar)
                .tone(tone)
                .targetDate(slot.getScheduledAt().toString())
                .deckFormat(format.name())
                .slideCount(format.isLegacy() ? null : slideCount)
                .brandKitId(schedule.getBrandKitId())
                .instagramAccountId(slot.getInstagramAccountId())
                .mediaFormat("CAROUSEL")
                .build();

        try {
            Job job = generationService.processGeneration(genRequest, DEFAULT_TENANT_ID);
            if (schedule.isAutoCrossPostToThreads() && !"STORY".equalsIgnoreCase(job.getMediaFormat())) {
                UUID resolvedThreadsAccountId = schedule.getThreadsAccountId();
                if (resolvedThreadsAccountId == null && schedule.getBrandKitId() != null) {
                    resolvedThreadsAccountId = brandKitRepository
                            .findByIdAndTenantId(schedule.getBrandKitId(), DEFAULT_TENANT_ID)
                            .map(BrandKitEntity::getThreadsAccountId)
                            .orElse(null);
                }
                job.setPublishToThreads(true);
                job.setThreadsAccountId(resolvedThreadsAccountId);
                // Leave threadsStatus NULL until human approval (GenerationService.approveJob promotes it to PENDING).
                job = jobRepository.save(job);
            }
            slot.setJobId(job.getId());
            slot.setSlotState(AutoQueueSlotState.QUEUED);
            slot.setErrorCode(null);
            slot.setErrorMessage(null);
            slot.setUpdatedAt(Instant.now(clock));
            slotRepository.save(slot);
            if (claimedTopic != null) {
                claimedTopic.setUsedJobId(job.getId());
                claimedTopic.setUpdatedAt(Instant.now(clock));
                topicRepository.save(claimedTopic);
            }
        } catch (AiQuotaExceededException ex) {
            markSlotError(slot, accountHandle, "AI_QUOTA_EXCEEDED", SecretRedactor.redact(ex.getMessage()));
        } catch (Exception ex) {
            String safeMessage = SecretRedactor.redact(ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName());
            markSlotError(slot, accountHandle, "GENERATION_FAILED", safeMessage);
        }
    }

    private Optional<AutoQueueTopic> claimNextPendingTopic(DeckFormat format, UUID accountId) {
        List<AutoQueueTopic> candidates = topicRepository.findMatchingTopics(
                DEFAULT_TENANT_ID, AutoQueueTopicStatus.PENDING, format.name(), accountId);
        Instant now = Instant.now(clock);
        for (AutoQueueTopic candidate : candidates) {
            int claimed = topicRepository.claimTopic(
                    candidate.getId(),
                    AutoQueueTopicStatus.PENDING,
                    AutoQueueTopicStatus.USED,
                    null,
                    now);
            if (claimed == 1) {
                candidate.setStatus(AutoQueueTopicStatus.USED);
                return Optional.of(candidate);
            }
        }
        return Optional.empty();
    }

    private Optional<String> discoverUncoveredRepo(String pillar, UUID accountId) {
        String language = mapPillarToLanguage(pillar);
        List<String> repos = gitHubMetadataService.searchTrendingReposOrThrow(language, 500, 10);
        for (String fullName : repos) {
            boolean alreadyUsed = jobRepository
                    .existsByTenantIdAndInstagramAccountIdAndTopicIgnoreCaseAndStatusNot(
                            DEFAULT_TENANT_ID, accountId, fullName, JobStatus.FAILED);
            if (!alreadyUsed) {
                return Optional.of(fullName);
            }
        }
        return Optional.empty();
    }

    private void markSlotError(AutoQueueSlot slot, String accountHandle, String errorCode, String errorMessage) {
        String safeError = SecretRedactor.redact(errorMessage);
        slot.setSlotState(AutoQueueSlotState.ERROR);
        slot.setErrorCode(errorCode);
        slot.setErrorMessage(safeError);
        slot.setUpdatedAt(Instant.now(clock));
        slotRepository.save(slot);
        log.warn("Auto-Queue slot {} ({}, {}) failed with {}: {}",
                slot.getId(), accountHandle, slot.getSlotLabel(), errorCode, safeError);
        if (notificationService != null) {
            notificationService.notifyAutoQueueAlert(
                    accountHandle,
                    slot.getSlotLabel(),
                    slot.getScheduledAt().toString(),
                    errorCode,
                    safeError,
                    slot.getId());
        }
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private List<String> collectExclusionTopics() {
        Set<String> topics = new LinkedHashSet<>();
        topicRepository.findByTenantIdOrderBySortOrderAscCreatedAtAsc(DEFAULT_TENANT_ID)
                .forEach(t -> topics.add(t.getTopic()));
        jobRepository.findTop20ByTenantIdOrderByCreatedAtDesc(DEFAULT_TENANT_ID)
                .forEach(j -> {
                    if (j.getTopic() != null) topics.add(j.getTopic());
                });
        return new ArrayList<>(topics);
    }

    private void ensureAccountExists(UUID accountId) {
        if (accountRepository.findByIdAndTenantId(accountId, DEFAULT_TENANT_ID).isEmpty()) {
            throw new IllegalArgumentException("Instagram account '" + accountId + "' was not found.");
        }
    }

    private AutoQueueSlotResponse hydrateSingleSlot(AutoQueueSlot slot) {
        InstagramAccount account = accountRepository.findByIdAndTenantId(slot.getInstagramAccountId(), DEFAULT_TENANT_ID).orElse(null);
        Job job = slot.getJobId() != null ? jobRepository.findById(slot.getJobId()).orElse(null) : null;
        return toSlotResponse(slot, account, job, instagramProperties.isDryRun(), Instant.now(clock));
    }

    private AutoQueueScheduleResponse toScheduleResponse(AutoQueueSchedule s, InstagramAccount account, Instant now) {
        ZoneId zone = parseZoneId(s.getTimezone());
        List<String> slotTimes = readSlotTimes(s.getSlotTimesJson());
        List<RotationEntry> rotation = readRotation(s.getRotationJson());
        LocalTime genAt = parseLocalTimeStrict(s.getGenerateAtTime(), "generateAtTime");
        ZonedDateTime nowLocal = now.atZone(zone);
        LocalDate nextGenDate = nowLocal.toLocalTime().isBefore(genAt)
                ? nowLocal.toLocalDate()
                : nowLocal.toLocalDate().plusDays(1);
        Instant nextGenerateAt = nextGenDate.atTime(genAt).atZone(zone).toInstant();
        LocalDate slotDate = nowLocal.toLocalDate().plusDays(1);
        List<Instant> nextSlotTimes = slotTimes.stream()
                .map(t -> slotDate.atTime(parseLocalTimeStrict(t, "slotTimes")).atZone(zone).toInstant())
                .toList();
        return new AutoQueueScheduleResponse(
                s.getId(),
                s.getTenantId(),
                s.getInstagramAccountId(),
                account != null ? account.getHandle() : null,
                s.getBrandKitId(),
                s.isEnabled(),
                s.getTimezone(),
                slotTimes,
                s.getGenerateAtTime(),
                rotation,
                s.getRotationCursor(),
                nextGenerateAt,
                nextSlotTimes,
                s.isAutoCrossPostToThreads(),
                s.getThreadsAccountId(),
                s.getCreatedAt(),
                s.getUpdatedAt());
    }

    private AutoQueueTopicResponse toTopicResponse(AutoQueueTopic t) {
        return new AutoQueueTopicResponse(
                t.getId(),
                t.getTenantId(),
                t.getInstagramAccountId(),
                t.getTopic(),
                t.getPillar(),
                t.getTone(),
                t.getDeckFormat(),
                t.getSlideCount(),
                t.getStatus().name(),
                t.getUsedJobId(),
                t.getSortOrder(),
                t.getSource().name(),
                t.getCreatedAt(),
                t.getUpdatedAt());
    }

    private AutoQueueSlotResponse toSlotResponse(
            AutoQueueSlot slot, InstagramAccount account, Job job, boolean dryRun, Instant now) {
        boolean overdue = job != null
                && job.getStatus() == JobStatus.COMPLETED
                && !slot.getScheduledAt().isAfter(now);
        return new AutoQueueSlotResponse(
                slot.getId(),
                slot.getScheduleId(),
                slot.getInstagramAccountId(),
                account != null ? account.getHandle() : null,
                slot.getScheduledAt(),
                slot.getSlotLabel(),
                slot.getSlotState().name(),
                slot.getSourceKind() != null ? slot.getSourceKind().name() : null,
                slot.getDeckFormat(),
                slot.getPillar(),
                slot.getTone(),
                slot.getSlideCount(),
                slot.getRotationIndex(),
                slot.getErrorCode(),
                SecretRedactor.redact(slot.getErrorMessage()),
                overdue,
                slot.getJobId(),
                job != null ? GenerationController.CarouselResponse.from(job, dryRun) : null,
                slot.getCreatedAt(),
                slot.getUpdatedAt());
    }

    private static List<String> normalizeAndValidateSlotTimes(List<String> rawTimes) {
        if (rawTimes == null || rawTimes.isEmpty()) {
            throw new IllegalArgumentException("'slotTimes' must contain at least 1 time (HH:mm).");
        }
        if (rawTimes.size() > MAX_SLOT_TIMES) {
            throw new IllegalArgumentException("'slotTimes' supports at most " + MAX_SLOT_TIMES + " slots per day.");
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String raw : rawTimes) {
            if (raw == null || raw.isBlank()) {
                throw new IllegalArgumentException("Slot time cannot be blank; expected HH:mm.");
            }
            String trimmed = raw.trim();
            LocalTime parsed = parseLocalTimeStrict(trimmed, "slotTimes");
            normalized.add(parsed.format(HH_MM_FORMATTER));
        }
        return normalized.stream().sorted().toList();
    }

    private static List<RotationEntry> normalizeAndValidateRotation(List<RotationEntry> rawRotation) {
        if (rawRotation == null || rawRotation.isEmpty()) {
            throw new IllegalArgumentException("'rotation' must contain at least 1 entry.");
        }
        List<RotationEntry> validated = new ArrayList<>(rawRotation.size());
        for (RotationEntry entry : rawRotation) {
            if (entry == null) {
                throw new IllegalArgumentException("Rotation entry cannot be null.");
            }
            DeckFormat format = DeckFormat.parseOrDefault(entry.deckFormat());
            int slides = format.isLegacy() ? 5 : DeckFormat.resolveSlideCount(format, entry.slideCount());
            String pillar = normalizeOptional(entry.pillar());
            if (pillar == null) {
                throw new IllegalArgumentException("Each rotation entry requires a non-blank 'pillar'.");
            }
            String tone = firstNonBlank(entry.tone(), "educational");
            validated.add(new RotationEntry(pillar, tone, format.name(), slides));
        }
        return validated;
    }

    private static ZoneId parseZoneId(String raw) {
        try {
            return ZoneId.of(raw);
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("Invalid timezone '" + raw + "'. Use a valid IANA zone ID (e.g., Asia/Kolkata).");
        }
    }

    private static LocalTime parseLocalTimeStrict(String raw, String field) {
        try {
            return LocalTime.parse(raw.trim(), HH_MM_FORMATTER);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Invalid '" + field + "' value '" + raw + "'. Expected 24-hour HH:mm (e.g., 09:00, 18:00, 20:00).");
        }
    }

    private static String formatZoneShortLabel(ZoneId zone) {
        if ("Asia/Kolkata".equals(zone.getId()) || "Asia/Calcutta".equals(zone.getId())) {
            return "IST";
        }
        return zone.getId();
    }

    private static String mapPillarToLanguage(String pillar) {
        String lower = pillar != null ? pillar.toLowerCase(Locale.ROOT) : "";
        if (lower.contains("rust")) return "Rust";
        if (lower.contains("ai") || lower.contains("python")) return "Python";
        if (lower.contains("java")) return "Java";
        return "Go";
    }

    private static AutoQueueTopicSource parseTopicSource(String raw) {
        if (raw == null || raw.isBlank()) {
            return AutoQueueTopicSource.MANUAL;
        }
        try {
            return AutoQueueTopicSource.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Invalid topic 'source' value '" + raw.trim() + "'. Supported: MANUAL, GEMINI_INVENTED.");
        }
    }

    private static String normalizeOptional(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String firstNonBlank(String... values) {
        if (values == null) return null;
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return null;
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize Auto-Queue configuration.", ex);
        }
    }

    private List<String> readSlotTimes(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            return DEFAULT_SLOT_TIMES;
        }
    }

    private List<RotationEntry> readRotation(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<List<RotationEntry>>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    record PendingSlotTask(
            UUID slotId,
            UUID scheduleId,
            RotationEntry entry,
            AutoQueueTopic preClaimedTopic,
            boolean manualReplace) {
    }
}
