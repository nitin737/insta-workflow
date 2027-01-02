package com.instaworkflow.api.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.autoqueue.InventedTopicItem;
import com.instaworkflow.api.dto.threadsautoqueue.CreateThreadsTopicsRequest;
import com.instaworkflow.api.dto.threadsautoqueue.InventThreadsTopicsRequest;
import com.instaworkflow.api.dto.threadsautoqueue.PatchThreadsTopicRequest;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueScheduleResponse;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueSlotResponse;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueTopicResponse;
import com.instaworkflow.api.dto.threadsautoqueue.UpsertThreadsScheduleRequest;
import com.instaworkflow.api.entity.AutoQueueSourceKind;
import com.instaworkflow.api.entity.AutoQueueTopicSource;
import com.instaworkflow.api.entity.AutoQueueTopicStatus;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.entity.ThreadsAutoQueueSchedule;
import com.instaworkflow.api.entity.ThreadsAutoQueueSlot;
import com.instaworkflow.api.entity.ThreadsAutoQueueSlotState;
import com.instaworkflow.api.entity.ThreadsAutoQueueTopic;
import com.instaworkflow.api.entity.ThreadsPostStyle;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueScheduleRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueSlotRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueTopicRepository;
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
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Night-before Auto-Queue orchestrator for standalone {@code THREADS_TEXT} posts.
 * Never acquires Playwright {@code browserLock} or calls {@code RenderingService} / {@code StorageService}.
 */
@Service
public class ThreadsAutoQueueService {

    private static final Logger log = LoggerFactory.getLogger(ThreadsAutoQueueService.class);
    public static final long DEFAULT_TENANT_ID = 1L;
    public static final String DEFAULT_TIMEZONE = "Asia/Kolkata";
    public static final String DEFAULT_GENERATE_AT = "20:00";
    public static final List<String> DEFAULT_SLOT_TIMES = List.of("09:00", "14:00", "19:00");
    public static final List<String> DEFAULT_STYLE_ROTATION = List.of(
            "HOT_TAKE", "TIP", "MINI_STORY", "QUESTION", "LIST_SHORT", "REPO_NOTE");
    public static final int MAX_SLOT_TIMES = 6;
    private static final String DEFAULT_PILLAR = "Go Bites";
    private static final String DEFAULT_TONE = "educational";
    private static final DateTimeFormatter HH_MM_FORMATTER = DateTimeFormatter.ofPattern("HH:mm")
            .withResolverStyle(ResolverStyle.STRICT);

    private final ThreadsAutoQueueScheduleRepository scheduleRepository;
    private final ThreadsAutoQueueTopicRepository topicRepository;
    private final ThreadsAutoQueueSlotRepository slotRepository;
    private final ThreadsAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final JobRepository jobRepository;
    private final ThreadsTextGenerationService textGenerationService;
    private final GitHubDiscoveryService gitHubDiscoveryService;
    private final GitHubMetadataService gitHubMetadataService;
    private final AutoQueueTopicInventionService topicInventionService;
    private final NotificationService notificationService;
    private final ThreadsProperties threadsProperties;
    private final Clock clock;
    private final long interJobDelayMs;
    private final Executor workerExecutor;
    private final ExecutorService ownedExecutorService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public ThreadsAutoQueueService(
            ThreadsAutoQueueScheduleRepository scheduleRepository,
            ThreadsAutoQueueTopicRepository topicRepository,
            ThreadsAutoQueueSlotRepository slotRepository,
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsTextGenerationService textGenerationService,
            GitHubDiscoveryService gitHubDiscoveryService,
            GitHubMetadataService gitHubMetadataService,
            AutoQueueTopicInventionService topicInventionService,
            NotificationService notificationService,
            ThreadsProperties threadsProperties,
            Clock clock,
            @Value("${app.auto-queue.inter-job-delay-ms:5000}") long interJobDelayMs) {
        this.scheduleRepository = scheduleRepository;
        this.topicRepository = topicRepository;
        this.slotRepository = slotRepository;
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.jobRepository = jobRepository;
        this.textGenerationService = textGenerationService;
        this.gitHubDiscoveryService = gitHubDiscoveryService;
        this.gitHubMetadataService = gitHubMetadataService;
        this.topicInventionService = topicInventionService;
        this.notificationService = notificationService;
        this.threadsProperties = threadsProperties;
        this.clock = clock != null ? clock : Clock.systemUTC();
        this.interJobDelayMs = Math.max(0L, interJobDelayMs);
        this.ownedExecutorService = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "threads-auto-queue-worker");
            t.setDaemon(true);
            return t;
        });
        this.workerExecutor = this.ownedExecutorService;
    }

    public ThreadsAutoQueueService(
            ThreadsAutoQueueScheduleRepository scheduleRepository,
            ThreadsAutoQueueTopicRepository topicRepository,
            ThreadsAutoQueueSlotRepository slotRepository,
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsTextGenerationService textGenerationService,
            GitHubDiscoveryService gitHubDiscoveryService,
            GitHubMetadataService gitHubMetadataService,
            AutoQueueTopicInventionService topicInventionService,
            NotificationService notificationService,
            ThreadsProperties threadsProperties,
            Clock clock,
            long interJobDelayMs,
            Executor workerExecutor) {
        this.scheduleRepository = scheduleRepository;
        this.topicRepository = topicRepository;
        this.slotRepository = slotRepository;
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.jobRepository = jobRepository;
        this.textGenerationService = textGenerationService;
        this.gitHubDiscoveryService = gitHubDiscoveryService;
        this.gitHubMetadataService = gitHubMetadataService;
        this.topicInventionService = topicInventionService;
        this.notificationService = notificationService;
        this.threadsProperties = threadsProperties;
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

    public List<ThreadsAutoQueueScheduleResponse> listSchedules() {
        Map<UUID, ThreadsAccount> accountsById = accountRepository
                .findByTenantIdOrderByHandleAsc(DEFAULT_TENANT_ID)
                .stream()
                .collect(Collectors.toMap(ThreadsAccount::getId, Function.identity()));
        Instant now = Instant.now(clock);
        return scheduleRepository.findByTenantIdOrderByCreatedAtAsc(DEFAULT_TENANT_ID)
                .stream()
                .map(s -> toScheduleResponse(s, accountsById.get(s.getThreadsAccountId()), now))
                .toList();
    }

    public ThreadsAutoQueueScheduleResponse upsertSchedule(UUID threadsAccountId, UpsertThreadsScheduleRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        ThreadsAccount account = accountRepository.findByIdAndTenantId(threadsAccountId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads account '" + threadsAccountId + "' was not found."));

        String brandKitId = normalizeOptional(req.brandKitId());
        if (brandKitId != null) {
            BrandKitEntity kit = brandKitRepository.findByIdAndTenantId(brandKitId, DEFAULT_TENANT_ID)
                    .orElseThrow(() -> new IllegalArgumentException("Brand Kit '" + brandKitId + "' was not found."));
            if (kit.getThreadsAccountId() != null && !kit.getThreadsAccountId().equals(threadsAccountId)) {
                throw new IllegalArgumentException(
                        "Brand Kit '" + brandKitId + "' is linked to a different Threads account.");
            }
        }

        String timezone = (req.timezone() == null || req.timezone().isBlank())
                ? DEFAULT_TIMEZONE
                : req.timezone().trim();
        parseZoneId(timezone);

        String generateAtTime = (req.generateAtTime() == null || req.generateAtTime().isBlank())
                ? DEFAULT_GENERATE_AT
                : req.generateAtTime().trim();
        parseLocalTimeStrict(generateAtTime, "generateAtTime");

        List<String> slotTimes = normalizeAndValidateSlotTimes(req.slotTimes());
        List<String> styleRotation = normalizeAndValidateStyleRotation(req.styleRotation());

        Instant now = Instant.now(clock);
        ThreadsAutoQueueSchedule schedule = scheduleRepository
                .findByTenantIdAndThreadsAccountId(DEFAULT_TENANT_ID, threadsAccountId)
                .orElseGet(() -> {
                    ThreadsAutoQueueSchedule fresh = new ThreadsAutoQueueSchedule();
                    fresh.setId(UUID.randomUUID());
                    fresh.setTenantId(DEFAULT_TENANT_ID);
                    fresh.setThreadsAccountId(threadsAccountId);
                    fresh.setCreatedAt(now);
                    return fresh;
                });

        schedule.setBrandKitId(brandKitId);
        schedule.setEnabled(req.enabled() != null ? req.enabled() : schedule.isEnabled());
        schedule.setTimezone(timezone);
        schedule.setSlotTimesJson(writeJson(slotTimes));
        schedule.setGenerateAtTime(generateAtTime);
        schedule.setStyleRotationJson(writeJson(styleRotation));
        if (req.rotationCursor() != null) {
            if (req.rotationCursor() < 0) {
                throw new IllegalArgumentException("'rotationCursor' must be >= 0.");
            }
            schedule.setRotationCursor(req.rotationCursor() % styleRotation.size());
        } else {
            schedule.setRotationCursor(Math.floorMod(schedule.getRotationCursor(), styleRotation.size()));
        }
        schedule.setUpdatedAt(now);

        ThreadsAutoQueueSchedule saved = scheduleRepository.save(schedule);
        return toScheduleResponse(saved, account, now);
    }

    public ThreadsAutoQueueScheduleResponse setScheduleEnabled(UUID threadsAccountId, Boolean enabled) {
        if (enabled == null) {
            throw new IllegalArgumentException("'enabled' boolean is required.");
        }
        ThreadsAccount account = accountRepository.findByIdAndTenantId(threadsAccountId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads account '" + threadsAccountId + "' was not found."));
        ThreadsAutoQueueSchedule schedule = scheduleRepository
                .findByTenantIdAndThreadsAccountId(DEFAULT_TENANT_ID, threadsAccountId)
                .orElseThrow(() -> new NoSuchElementException(
                        "No Threads Auto-Queue schedule configured for Threads account '" + threadsAccountId + "'."));
        schedule.setEnabled(enabled);
        schedule.setUpdatedAt(Instant.now(clock));
        return toScheduleResponse(scheduleRepository.save(schedule), account, Instant.now(clock));
    }

    // -------------------------------------------------------------------------
    // Topics (Backlog)
    // -------------------------------------------------------------------------

    public List<ThreadsAutoQueueTopicResponse> listTopics(String rawStatus, String rawPostStyle, UUID threadsAccountId) {
        AutoQueueTopicStatus status = null;
        if (rawStatus != null && !rawStatus.isBlank()) {
            try {
                status = AutoQueueTopicStatus.valueOf(rawStatus.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException(
                        "Invalid 'status' value '" + rawStatus.trim() + "'. Supported: PENDING, USED, SKIPPED.");
            }
        }
        String postStyle = null;
        if (rawPostStyle != null && !rawPostStyle.isBlank()) {
            postStyle = ThreadsPostStyle.parse(rawPostStyle).name();
        }
        return topicRepository.searchTopics(DEFAULT_TENANT_ID, status, postStyle, threadsAccountId)
                .stream()
                .map(this::toTopicResponse)
                .toList();
    }

    public List<ThreadsAutoQueueTopicResponse> createTopics(CreateThreadsTopicsRequest req) {
        if (req == null || req.topics() == null || req.topics().isEmpty()) {
            throw new IllegalArgumentException("'topics' must contain at least 1 topic.");
        }
        if (req.threadsAccountId() != null) {
            ensureAccountExists(req.threadsAccountId());
        }
        int nextSort = topicRepository.findMaxSortOrder(DEFAULT_TENANT_ID) + 1;
        Instant now = Instant.now(clock);
        List<ThreadsAutoQueueTopicResponse> created = new ArrayList<>();
        Set<String> batchSeen = new LinkedHashSet<>();

        for (CreateThreadsTopicsRequest.TopicInput item : req.topics()) {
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
            ThreadsPostStyle style = ThreadsPostStyle.parse(item.postStyle());
            String pillar = normalizeOptional(item.pillar());
            String tone = normalizeOptional(item.tone());
            AutoQueueTopicSource source = parseTopicSource(item.source());

            ThreadsAutoQueueTopic entity = new ThreadsAutoQueueTopic();
            entity.setId(UUID.randomUUID());
            entity.setTenantId(DEFAULT_TENANT_ID);
            entity.setThreadsAccountId(req.threadsAccountId());
            entity.setTopic(cleanTopic);
            entity.setPillar(pillar);
            entity.setTone(tone);
            entity.setPostStyle(style.name());
            entity.setStatus(AutoQueueTopicStatus.PENDING);
            entity.setSortOrder(nextSort++);
            entity.setSource(source);
            entity.setCreatedAt(now);
            entity.setUpdatedAt(now);
            created.add(toTopicResponse(topicRepository.save(entity)));
        }
        return created;
    }

    public ThreadsAutoQueueTopicResponse patchTopic(UUID topicId, PatchThreadsTopicRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        ThreadsAutoQueueTopic entity = topicRepository.findByIdAndTenantId(topicId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads topic '" + topicId + "' was not found."));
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
        if (req.postStyle() != null) {
            entity.setPostStyle(ThreadsPostStyle.parse(req.postStyle()).name());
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
        ThreadsAutoQueueTopic entity = topicRepository.findByIdAndTenantId(topicId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads topic '" + topicId + "' was not found."));
        topicRepository.delete(entity);
    }

    /**
     * Explicit, button-click-only Gemini topic invention for Threads posts.
     */
    public List<InventedTopicItem> inventTopics(InventThreadsTopicsRequest req) {
        if (req == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        ThreadsPostStyle style = (req.postStyle() == null || req.postStyle().isBlank())
                ? ThreadsPostStyle.TIP
                : ThreadsPostStyle.parse(req.postStyle());
        int count = req.count() != null ? req.count() : 3;
        String pillar = firstNonBlank(req.pillar(), DEFAULT_PILLAR);
        String tone = firstNonBlank(req.tone(), DEFAULT_TONE);
        boolean persist = Boolean.TRUE.equals(req.persist());
        if (req.threadsAccountId() != null) {
            ensureAccountExists(req.threadsAccountId());
        }

        List<String> exclusions = collectExclusionTopics();
        List<String> invented = topicInventionService.inventTopics(
                DeckFormat.TUTORIAL,
                pillar + " (Threads " + style.name() + ")",
                tone,
                count,
                exclusions);

        List<InventedTopicItem> results = new ArrayList<>(invented.size());
        int nextSort = persist ? topicRepository.findMaxSortOrder(DEFAULT_TENANT_ID) + 1 : 0;
        Instant now = Instant.now(clock);
        for (String topic : invented) {
            UUID savedId = null;
            if (persist) {
                ThreadsAutoQueueTopic entity = new ThreadsAutoQueueTopic();
                entity.setId(UUID.randomUUID());
                entity.setTenantId(DEFAULT_TENANT_ID);
                entity.setThreadsAccountId(req.threadsAccountId());
                entity.setTopic(topic);
                entity.setPillar(pillar);
                entity.setTone(tone);
                entity.setPostStyle(style.name());
                entity.setStatus(AutoQueueTopicStatus.PENDING);
                entity.setSortOrder(nextSort++);
                entity.setSource(AutoQueueTopicSource.GEMINI_INVENTED);
                entity.setCreatedAt(now);
                entity.setUpdatedAt(now);
                savedId = topicRepository.save(entity).getId();
            }
            results.add(new InventedTopicItem(topic, pillar, tone, style.name(), 0, savedId));
        }
        return results;
    }

    // -------------------------------------------------------------------------
    // Slots & Scheduling
    // -------------------------------------------------------------------------

    public List<ThreadsAutoQueueSlotResponse> listSlots(Instant from, Instant to, UUID threadsAccountId) {
        List<ThreadsAutoQueueSlot> slots = slotRepository.findInDateRange(DEFAULT_TENANT_ID, from, to, threadsAccountId);
        if (slots.isEmpty()) {
            return List.of();
        }
        Map<UUID, ThreadsAccount> accountsById = accountRepository
                .findByTenantIdOrderByHandleAsc(DEFAULT_TENANT_ID)
                .stream()
                .collect(Collectors.toMap(ThreadsAccount::getId, Function.identity()));
        List<UUID> jobIds = slots.stream()
                .map(ThreadsAutoQueueSlot::getJobId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, Job> jobsById = jobIds.isEmpty()
                ? Map.of()
                : jobRepository.findAllById(jobIds).stream().collect(Collectors.toMap(Job::getId, Function.identity()));
        boolean dryRun = threadsProperties != null && threadsProperties.isDryRun();
        Instant now = Instant.now(clock);
        return slots.stream()
                .map(s -> toSlotResponse(
                        s,
                        accountsById.get(s.getThreadsAccountId()),
                        s.getJobId() != null ? jobsById.get(s.getJobId()) : null,
                        dryRun,
                        now))
                .toList();
    }

    public int processDueSchedules() {
        Instant now = Instant.now(clock);
        List<ThreadsAutoQueueSchedule> enabledSchedules = scheduleRepository.findByTenantIdAndEnabledTrue(DEFAULT_TENANT_ID);
        List<PendingSlotTask> tasksToRun = new ArrayList<>();

        for (ThreadsAutoQueueSchedule schedule : enabledSchedules) {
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

    public List<ThreadsAutoQueueSlotResponse> triggerScheduleForDate(UUID threadsAccountId, LocalDate explicitDate) {
        ThreadsAccount account = accountRepository.findByIdAndTenantId(threadsAccountId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads account '" + threadsAccountId + "' was not found."));
        ThreadsAutoQueueSchedule schedule = scheduleRepository
                .findByTenantIdAndThreadsAccountId(DEFAULT_TENANT_ID, threadsAccountId)
                .orElseThrow(() -> new NoSuchElementException(
                        "No Threads Auto-Queue schedule configured for Threads account '" + threadsAccountId + "'."));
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

    public ThreadsAutoQueueSlotResponse skipSlot(UUID slotId) {
        ThreadsAutoQueueSlot slot = slotRepository.findByIdAndTenantId(slotId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads Auto-Queue slot '" + slotId + "' was not found."));
        ensureSlotCanBeModified(slotId, slot, "skipping");
        slot.setSlotState(ThreadsAutoQueueSlotState.SKIPPED);
        slot.setErrorCode(null);
        slot.setErrorMessage(null);
        slot.setUpdatedAt(Instant.now(clock));
        return hydrateSingleSlot(slotRepository.save(slot));
    }

    public ThreadsAutoQueueSlotResponse regenerateSlot(UUID slotId) {
        ThreadsAutoQueueSlot slot = slotRepository.findByIdAndTenantId(slotId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads Auto-Queue slot '" + slotId + "' was not found."));
        ensureSlotCanBeModified(slotId, slot, "regenerating");
        ThreadsAutoQueueSchedule schedule = scheduleRepository.findByIdAndTenantId(slot.getScheduleId(), DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Schedule for Threads slot '" + slotId + "' was not found."));
        ThreadsPostStyle style = ThreadsPostStyle.parse(firstNonBlank(slot.getPostStyle(), ThreadsPostStyle.TIP.name()));
        slot.setSlotState(ThreadsAutoQueueSlotState.QUEUED);
        slot.setErrorCode(null);
        slot.setErrorMessage(null);
        slot.setJobId(null);
        slot.setUpdatedAt(Instant.now(clock));
        ThreadsAutoQueueSlot saved = slotRepository.save(slot);
        enqueueSequential(List.of(new PendingSlotTask(saved.getId(), schedule.getId(), style, null, true)));
        ThreadsAutoQueueSlot latest = slotRepository.findByIdAndTenantId(saved.getId(), DEFAULT_TENANT_ID).orElse(saved);
        return hydrateSingleSlot(latest);
    }

    public ThreadsAutoQueueSlotResponse inventAndGenerateForSlot(UUID slotId) {
        ThreadsAutoQueueSlot slot = slotRepository.findByIdAndTenantId(slotId, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Threads Auto-Queue slot '" + slotId + "' was not found."));
        ensureSlotCanBeModified(slotId, slot, "replacing");
        ThreadsAutoQueueSchedule schedule = scheduleRepository.findByIdAndTenantId(slot.getScheduleId(), DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NoSuchElementException("Schedule for Threads slot '" + slotId + "' was not found."));

        ThreadsPostStyle style = ThreadsPostStyle.parse(firstNonBlank(slot.getPostStyle(), ThreadsPostStyle.TIP.name()));
        String pillar = firstNonBlank(slot.getPillar(), DEFAULT_PILLAR);
        String tone = firstNonBlank(slot.getTone(), DEFAULT_TONE);

        // Synchronous call so Gemini 429 propagates cleanly as HTTP 429 + Retry-After on button click.
        List<String> invented = topicInventionService.inventTopics(
                DeckFormat.TUTORIAL,
                pillar + " (Threads " + style.name() + ")",
                tone,
                1,
                collectExclusionTopics());
        String chosenTopic = invented.get(0);

        Instant now = Instant.now(clock);
        ThreadsAutoQueueTopic topicEntity = new ThreadsAutoQueueTopic();
        topicEntity.setId(UUID.randomUUID());
        topicEntity.setTenantId(DEFAULT_TENANT_ID);
        topicEntity.setThreadsAccountId(slot.getThreadsAccountId());
        topicEntity.setTopic(chosenTopic);
        topicEntity.setPillar(pillar);
        topicEntity.setTone(tone);
        topicEntity.setPostStyle(style.name());
        topicEntity.setStatus(AutoQueueTopicStatus.USED);
        topicEntity.setSortOrder(topicRepository.findMaxSortOrder(DEFAULT_TENANT_ID) + 1);
        topicEntity.setSource(AutoQueueTopicSource.GEMINI_INVENTED);
        topicEntity.setCreatedAt(now);
        topicEntity.setUpdatedAt(now);
        ThreadsAutoQueueTopic savedTopic = topicRepository.save(topicEntity);

        slot.setSlotState(ThreadsAutoQueueSlotState.QUEUED);
        slot.setSourceKind(AutoQueueSourceKind.GEMINI_INVENTED);
        slot.setErrorCode(null);
        slot.setErrorMessage(null);
        slot.setJobId(null);
        slot.setUpdatedAt(now);
        ThreadsAutoQueueSlot savedSlot = slotRepository.save(slot);

        enqueueSequential(List.of(new PendingSlotTask(savedSlot.getId(), schedule.getId(), style, savedTopic, false)));
        ThreadsAutoQueueSlot latest = slotRepository.findByIdAndTenantId(savedSlot.getId(), DEFAULT_TENANT_ID).orElse(savedSlot);
        return hydrateSingleSlot(latest);
    }

    // -------------------------------------------------------------------------
    // Internal scheduling & worker
    // -------------------------------------------------------------------------

    List<PendingSlotTask> reserveSlotsForDate(ThreadsAutoQueueSchedule schedule, LocalDate targetDate, Instant now) {
        ZoneId zone = parseZoneId(schedule.getTimezone());
        List<String> slotTimes = readStringList(schedule.getSlotTimesJson(), DEFAULT_SLOT_TIMES);
        List<String> styleRotation = readStringList(schedule.getStyleRotationJson(), DEFAULT_STYLE_ROTATION);
        if (styleRotation.isEmpty() || slotTimes.isEmpty()) {
            return List.of();
        }
        String zoneLabel = formatZoneShortLabel(zone);
        List<PendingSlotTask> tasks = new ArrayList<>();
        int cursor = Math.floorMod(schedule.getRotationCursor(), styleRotation.size());
        boolean cursorAdvanced = false;

        for (String rawTime : slotTimes) {
            LocalTime slotTime = parseLocalTimeStrict(rawTime, "slotTimes");
            Instant scheduledAt = targetDate.atTime(slotTime).atZone(zone).toInstant();
            if (!scheduledAt.isAfter(now)) {
                continue;
            }
            if (slotRepository.existsByTenantIdAndThreadsAccountIdAndScheduledAt(
                    DEFAULT_TENANT_ID, schedule.getThreadsAccountId(), scheduledAt)) {
                continue;
            }

            ThreadsPostStyle style = ThreadsPostStyle.parse(styleRotation.get(cursor));
            ThreadsAutoQueueSlot slot = new ThreadsAutoQueueSlot();
            slot.setId(UUID.randomUUID());
            slot.setTenantId(DEFAULT_TENANT_ID);
            slot.setScheduleId(schedule.getId());
            slot.setThreadsAccountId(schedule.getThreadsAccountId());
            slot.setScheduledAt(scheduledAt);
            slot.setSlotLabel(rawTime + " " + zoneLabel);
            slot.setSlotState(ThreadsAutoQueueSlotState.QUEUED);
            slot.setPostStyle(style.name());
            slot.setPillar(DEFAULT_PILLAR);
            slot.setTone(DEFAULT_TONE);
            slot.setRotationIndex(cursor);
            slot.setCreatedAt(now);
            slot.setUpdatedAt(now);

            try {
                ThreadsAutoQueueSlot saved = slotRepository.saveAndFlush(slot);
                cursor = (cursor + 1) % styleRotation.size();
                cursorAdvanced = true;
                tasks.add(new PendingSlotTask(saved.getId(), schedule.getId(), style, null, false));
            } catch (DataIntegrityViolationException ex) {
                log.debug("Skipping already-reserved Threads slot for account {} at {}",
                        schedule.getThreadsAccountId(), scheduledAt);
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
        ThreadsAutoQueueSlot slot = slotRepository.findByIdAndTenantId(task.slotId(), DEFAULT_TENANT_ID).orElse(null);
        if (slot == null || slot.getSlotState() == ThreadsAutoQueueSlotState.SKIPPED) {
            return;
        }
        ThreadsAutoQueueSchedule schedule = scheduleRepository.findByIdAndTenantId(task.scheduleId(), DEFAULT_TENANT_ID).orElse(null);
        if (schedule == null) {
            return;
        }
        ThreadsAccount account = accountRepository.findByIdAndTenantId(slot.getThreadsAccountId(), DEFAULT_TENANT_ID).orElse(null);
        String accountHandle = account != null ? account.getHandle() : slot.getThreadsAccountId().toString();

        ThreadsPostStyle style = task.style();
        String pillar = firstNonBlank(slot.getPillar(), DEFAULT_PILLAR);
        String tone = firstNonBlank(slot.getTone(), DEFAULT_TONE);

        slot.setSlotState(ThreadsAutoQueueSlotState.GENERATING);
        slot.setUpdatedAt(Instant.now(clock));
        slotRepository.save(slot);

        String topic;
        ThreadsAutoQueueTopic claimedTopic = task.preClaimedTopic();
        AutoQueueSourceKind sourceKind;

        if (claimedTopic != null) {
            topic = claimedTopic.getTopic();
            sourceKind = AutoQueueSourceKind.GEMINI_INVENTED;
        } else {
            Optional<ThreadsAutoQueueTopic> backlogTopic = claimNextPendingTopic(style, slot.getThreadsAccountId());
            if (backlogTopic.isPresent()) {
                claimedTopic = backlogTopic.get();
                topic = claimedTopic.getTopic();
                pillar = firstNonBlank(claimedTopic.getPillar(), pillar);
                tone = firstNonBlank(claimedTopic.getTone(), tone);
                sourceKind = task.manualReplace() ? AutoQueueSourceKind.MANUAL_REPLACE : AutoQueueSourceKind.TOPIC_BACKLOG;
            } else if (style.usesGitHubGrounding()) {
                try {
                    Optional<String> discovered = discoverUncoveredRepo(pillar, slot.getThreadsAccountId());
                    if (discovered.isEmpty()) {
                        markSlotError(slot, accountHandle, "NO_TOPIC",
                                "No uncovered trending GitHub repos found for pillar '" + pillar + "'. Add a REPO_NOTE topic or click 'Invent Topic & Generate'.");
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
                        "No PENDING topic in backlog for Threads style " + style.name() + ". Add topics or click 'Invent Topic & Generate'.");
                return;
            }
        }

        String repoContext = null;
        if (style.usesGitHubGrounding()) {
            if (gitHubMetadataService != null) {
                repoContext = gitHubMetadataService.fetchRepoStats(topic)
                        .map(GitHubMetadataService.GitHubRepoStats::toPromptContext)
                        .orElse(null);
            }
            if (repoContext == null || repoContext.isBlank()) {
                releaseTopicIfUnlinked(claimedTopic, task.preClaimedTopic() == null);
                markSlotError(slot, accountHandle, "GROUNDING_FAILED",
                        "Could not fetch verified GitHub metadata for REPO_NOTE topic '" + topic + "'.");
                return;
            }
        }

        slot.setSourceKind(sourceKind);
        slot.setPillar(pillar);
        slot.setTone(tone);
        slot.setUpdatedAt(Instant.now(clock));
        slotRepository.save(slot);

        try {
            Job job = textGenerationService.generateAndSaveJob(
                    DEFAULT_TENANT_ID,
                    slot.getThreadsAccountId(),
                    schedule.getBrandKitId(),
                    topic,
                    style,
                    pillar,
                    tone,
                    slot.getScheduledAt(),
                    repoContext);

            slot.setJobId(job.getId());
            slot.setSlotState(ThreadsAutoQueueSlotState.READY);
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
            releaseTopicIfUnlinked(claimedTopic, task.preClaimedTopic() == null);
            markSlotError(slot, accountHandle, "AI_QUOTA_EXCEEDED", SecretRedactor.redact(ex.getMessage()));
        } catch (Exception ex) {
            releaseTopicIfUnlinked(claimedTopic, task.preClaimedTopic() == null);
            String safeMessage = SecretRedactor.redact(
                    ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName());
            markSlotError(slot, accountHandle, "GENERATION_FAILED", safeMessage);
        }
    }

    private void releaseTopicIfUnlinked(ThreadsAutoQueueTopic claimedTopic, boolean fromBacklog) {
        if (!fromBacklog || claimedTopic == null || claimedTopic.getUsedJobId() != null) {
            return;
        }
        topicRepository.releaseClaimedTopic(
                claimedTopic.getId(),
                AutoQueueTopicStatus.USED,
                AutoQueueTopicStatus.PENDING,
                Instant.now(clock));
    }

    private Optional<ThreadsAutoQueueTopic> claimNextPendingTopic(ThreadsPostStyle style, UUID accountId) {
        List<ThreadsAutoQueueTopic> candidates = topicRepository.findMatchingTopics(
                DEFAULT_TENANT_ID, AutoQueueTopicStatus.PENDING, style.name(), accountId);
        Instant now = Instant.now(clock);
        for (ThreadsAutoQueueTopic candidate : candidates) {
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

    private Optional<String> discoverUncoveredRepo(String pillar, UUID threadsAccountId) {
        String language = mapPillarToLanguage(pillar);
        List<String> repos = gitHubDiscoveryService.searchTrendingReposOrThrow(language, 500, 10);
        for (String fullName : repos) {
            boolean alreadyUsed = jobRepository
                    .existsByTenantIdAndThreadsAccountIdAndTopicIgnoreCaseAndStatusNot(
                            DEFAULT_TENANT_ID, threadsAccountId, fullName, JobStatus.FAILED);
            if (!alreadyUsed) {
                return Optional.of(fullName);
            }
        }
        return Optional.empty();
    }

    private void ensureSlotCanBeModified(UUID slotId, ThreadsAutoQueueSlot slot, String actionVerb) {
        if (slot.getJobId() == null) {
            return;
        }
        Optional<Job> existingJob = jobRepository.findById(slot.getJobId());
        if (existingJob.isEmpty()) {
            return;
        }
        Job job = existingJob.get();
        ThreadsPublishStatus threadsStatus = job.getThreadsStatus();
        if (job.getStatus() == JobStatus.APPROVED
                || job.getStatus() == JobStatus.PUBLISHING
                || job.getStatus() == JobStatus.PUBLISHED
                || threadsStatus == ThreadsPublishStatus.PENDING
                || threadsStatus == ThreadsPublishStatus.PUBLISHING
                || threadsStatus == ThreadsPublishStatus.PUBLISHED) {
            throw new IllegalStateException(
                    "Threads slot '" + slotId + "' has an approved or published job (" + job.getStatus()
                            + "). Manage it in Publish Queue before " + actionVerb + ".");
        }
    }

    private void markSlotError(ThreadsAutoQueueSlot slot, String accountHandle, String errorCode, String errorMessage) {
        String safeError = SecretRedactor.redact(errorMessage);
        slot.setSlotState(ThreadsAutoQueueSlotState.ERROR);
        slot.setErrorCode(errorCode);
        slot.setErrorMessage(safeError);
        slot.setUpdatedAt(Instant.now(clock));
        slotRepository.save(slot);
        log.warn("Threads Auto-Queue slot {} ({}, {}) failed with {}: {}",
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
                    if (j.getTopic() != null) {
                        topics.add(j.getTopic());
                    }
                });
        return new ArrayList<>(topics);
    }

    private void ensureAccountExists(UUID accountId) {
        if (accountRepository.findByIdAndTenantId(accountId, DEFAULT_TENANT_ID).isEmpty()) {
            throw new IllegalArgumentException("Threads account '" + accountId + "' was not found.");
        }
    }

    private ThreadsAutoQueueSlotResponse hydrateSingleSlot(ThreadsAutoQueueSlot slot) {
        ThreadsAccount account = accountRepository.findByIdAndTenantId(slot.getThreadsAccountId(), DEFAULT_TENANT_ID).orElse(null);
        Job job = slot.getJobId() != null ? jobRepository.findById(slot.getJobId()).orElse(null) : null;
        boolean dryRun = threadsProperties != null && threadsProperties.isDryRun();
        return toSlotResponse(slot, account, job, dryRun, Instant.now(clock));
    }

    private ThreadsAutoQueueScheduleResponse toScheduleResponse(
            ThreadsAutoQueueSchedule s, ThreadsAccount account, Instant now) {
        ZoneId zone = parseZoneId(s.getTimezone());
        List<String> slotTimes = readStringList(s.getSlotTimesJson(), DEFAULT_SLOT_TIMES);
        List<String> styleRotation = readStringList(s.getStyleRotationJson(), DEFAULT_STYLE_ROTATION);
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
        return new ThreadsAutoQueueScheduleResponse(
                s.getId(),
                s.getTenantId(),
                s.getThreadsAccountId(),
                account != null ? account.getHandle() : null,
                s.getBrandKitId(),
                s.isEnabled(),
                s.getTimezone(),
                slotTimes,
                s.getGenerateAtTime(),
                styleRotation,
                s.getRotationCursor(),
                nextGenerateAt,
                nextSlotTimes,
                s.getCreatedAt(),
                s.getUpdatedAt());
    }

    private ThreadsAutoQueueTopicResponse toTopicResponse(ThreadsAutoQueueTopic t) {
        return new ThreadsAutoQueueTopicResponse(
                t.getId(),
                t.getTenantId(),
                t.getThreadsAccountId(),
                t.getTopic(),
                t.getPillar(),
                t.getTone(),
                t.getPostStyle(),
                t.getStatus().name(),
                t.getUsedJobId(),
                t.getSortOrder(),
                t.getSource().name(),
                t.getCreatedAt(),
                t.getUpdatedAt());
    }

    private ThreadsAutoQueueSlotResponse toSlotResponse(
            ThreadsAutoQueueSlot slot, ThreadsAccount account, Job job, boolean dryRun, Instant now) {
        boolean overdue = job != null
                && job.getStatus() == JobStatus.COMPLETED
                && !slot.getScheduledAt().isAfter(now);
        return new ThreadsAutoQueueSlotResponse(
                slot.getId(),
                slot.getScheduleId(),
                slot.getThreadsAccountId(),
                account != null ? account.getHandle() : null,
                slot.getScheduledAt(),
                slot.getSlotLabel(),
                slot.getSlotState().name(),
                slot.getSourceKind() != null ? slot.getSourceKind().name() : null,
                slot.getPostStyle(),
                slot.getPillar(),
                slot.getTone(),
                slot.getRotationIndex(),
                slot.getErrorCode(),
                SecretRedactor.redact(slot.getErrorMessage()),
                overdue,
                slot.getJobId(),
                job != null ? com.instaworkflow.api.controller.GenerationController.CarouselResponse.from(job, dryRun) : null,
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
            LocalTime parsed = parseLocalTimeStrict(raw.trim(), "slotTimes");
            normalized.add(parsed.format(HH_MM_FORMATTER));
        }
        return normalized.stream().sorted().toList();
    }

    private static List<String> normalizeAndValidateStyleRotation(List<String> rawStyles) {
        if (rawStyles == null || rawStyles.isEmpty()) {
            throw new IllegalArgumentException("'styleRotation' must contain at least 1 style.");
        }
        List<String> validated = new ArrayList<>(rawStyles.size());
        for (String raw : rawStyles) {
            validated.add(ThreadsPostStyle.parse(raw).name());
        }
        return validated;
    }

    private static ZoneId parseZoneId(String raw) {
        try {
            return ZoneId.of(raw);
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException(
                    "Invalid timezone '" + raw + "'. Use a valid IANA zone ID (e.g., Asia/Kolkata).");
        }
    }

    private static LocalTime parseLocalTimeStrict(String raw, String field) {
        try {
            return LocalTime.parse(raw.trim(), HH_MM_FORMATTER);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Invalid '" + field + "' value '" + raw + "'. Expected 24-hour HH:mm (e.g., 09:00, 14:00, 19:00).");
        }
    }

    private static String formatZoneShortLabel(ZoneId zone) {
        if ("Asia/Kolkata".equals(zone.getId()) || "Asia/Calcutta".equals(zone.getId())) {
            return "IST";
        }
        String id = zone.getId();
        return id.length() > 55 ? id.substring(0, 55) : id;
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
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if ("AI_INVENTED".equals(normalized)) {
            return AutoQueueTopicSource.GEMINI_INVENTED;
        }
        try {
            return AutoQueueTopicSource.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Invalid topic 'source' value '" + raw.trim() + "'. Supported: MANUAL, GEMINI_INVENTED.");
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
            throw new IllegalStateException("Failed to serialize Threads Auto-Queue configuration.", ex);
        }
    }

    private List<String> readStringList(String json, List<String> fallback) {
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            return fallback;
        }
    }

    record PendingSlotTask(
            UUID slotId,
            UUID scheduleId,
            ThreadsPostStyle style,
            ThreadsAutoQueueTopic preClaimedTopic,
            boolean manualReplace) {
    }
}
