package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.dto.CreatePostInsightRequest;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.util.TimestampParser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.DoubleSummaryStatistics;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AnalyticsService {

    private static final Logger log = LoggerFactory.getLogger(AnalyticsService.class);
    private static final List<String> DEFAULT_PILLARS = List.of(
            "Go Bites",
            "Rust Systems",
            "AI Systems",
            "DevOps",
            "Go LLM",
            "Go Agents",
            "Go MCP",
            "Go RAG",
            "Go Vector DB",
            "Go Inference",
            "Go Web3",
            "Go EVM",
            "Go DeFi",
            "Go Nodes",
            "Go P2P",
            "Go Crypto",
            "Go Distributed",
            "Go Consensus",
            "Go eBPF",
            "Go K8s",
            "Go Networking",
            "Go Concurrency",
            "Go Perf",
            "Go CLI");

    private static final int DEFAULT_TREND_DAYS = 30;
    private static final int MAX_TREND_DAYS = 366;

    private final JobRepository jobRepository;
    private final PostInsightRepository insightRepository;
    private final InstagramCredentialResolver credentialResolver;
    private final ThreadsCredentialResolver threadsCredentialResolver;
    private final RestClient restClient;
    private final RestClient threadsRestClient;
    private final boolean enabled;
    private final Random random = new Random();

    @Autowired
    public AnalyticsService(
            JobRepository jobRepository,
            PostInsightRepository insightRepository,
            InstagramProperties instagramProperties,
            InstagramCredentialResolver credentialResolver,
            ThreadsProperties threadsProperties,
            ThreadsCredentialResolver threadsCredentialResolver,
            @Value("${app.analytics.enabled:false}") boolean enabled) {
        this(
                jobRepository,
                insightRepository,
                credentialResolver,
                RestClient.builder()
                        .baseUrl(instagramProperties.getApiUrl() != null && !instagramProperties.getApiUrl().isBlank()
                                ? instagramProperties.getApiUrl().trim()
                                : InstagramProperties.DEFAULT_API_URL)
                        .build(),
                threadsCredentialResolver,
                RestClient.builder()
                        .baseUrl(threadsProperties != null
                                && threadsProperties.getApiUrl() != null
                                && !threadsProperties.getApiUrl().isBlank()
                                ? threadsProperties.getApiUrl().trim()
                                : ThreadsProperties.DEFAULT_API_URL)
                        .build(),
                enabled);
    }

    public AnalyticsService(
            JobRepository jobRepository,
            PostInsightRepository insightRepository,
            InstagramCredentialResolver credentialResolver,
            RestClient restClient,
            boolean enabled) {
        this(jobRepository, insightRepository, credentialResolver, restClient, null, null, enabled);
    }

    public AnalyticsService(
            JobRepository jobRepository,
            PostInsightRepository insightRepository,
            InstagramCredentialResolver credentialResolver,
            RestClient restClient,
            ThreadsCredentialResolver threadsCredentialResolver,
            RestClient threadsRestClient,
            boolean enabled) {
        this.jobRepository = jobRepository;
        this.insightRepository = insightRepository;
        this.credentialResolver = credentialResolver;
        this.restClient = restClient;
        this.threadsCredentialResolver = threadsCredentialResolver;
        this.threadsRestClient = threadsRestClient;
        this.enabled = enabled;
    }

    @Scheduled(fixedDelay = 3600000)
    public void collectInsightsForPublishedJobs() {
        if (!enabled) {
            return;
        }
        collectInsights();
    }

    /**
     * Fetches Instagram Insights for all {@link JobStatus#PUBLISHED} jobs that have a
     * non-blank {@code instagramMediaId}. Returns per-run counts so manual triggers can
     * report progress immediately without waiting for the hourly scheduler.
     */
    public CollectionResult collectInsights() {
        List<Job> published = jobRepository.findByStatus(JobStatus.PUBLISHED);
        int collected = 0;
        int skipped = 0;
        int failed = 0;
        for (Job job : published) {
            if (job.getInstagramMediaId() == null || job.getInstagramMediaId().isBlank()) {
                skipped++;
                continue;
            }
            if (isBlank(job.getPillar())) {
                log.warn("Skipping insights collection for job {} (media {}): missing pillar metadata",
                        job.getId(), job.getInstagramMediaId());
                skipped++;
                continue;
            }
            try {
                InstagramCredentialResolver.ResolvedCredentials credentials =
                        credentialResolver.resolveForJob(job, false);
                if (credentials.accessToken() == null || credentials.accessToken().isBlank()) {
                    String label = credentials.isGlobalFallback()
                            ? InstagramCredentialResolver.GLOBAL_CREDENTIAL_LABEL
                            : "account " + credentials.handleOrLabel();
                    log.warn("Skipping insights collection for job {} (media {}): missing token for {}",
                            job.getId(), job.getInstagramMediaId(), label);
                    skipped++;
                    continue;
                }
                if (fetchAndRecordInsights(job, credentials)) {
                    collected++;
                } else {
                    failed++;
                }
            } catch (Exception e) {
                log.warn("Failed to resolve credentials or collect insights for job {} (media {}): {}",
                        job.getId(), job.getInstagramMediaId(), SecretRedactor.redact(e.getMessage()));
                failed++;
            }
        }

        if (threadsCredentialResolver != null && threadsRestClient != null) {
            CollectionResult threadsResult = collectThreadsInsights();
            collected += threadsResult.collected();
            skipped += threadsResult.skipped();
            failed += threadsResult.failed();
        }
        return new CollectionResult(collected, skipped, failed);
    }

    public CollectionResult collectThreadsInsights() {
        if (threadsCredentialResolver == null || threadsRestClient == null) {
            return new CollectionResult(0, 0, 0);
        }
        List<Job> publishedThreads = jobRepository.findByThreadsStatus(ThreadsPublishStatus.PUBLISHED);
        int collected = 0;
        int skipped = 0;
        int failed = 0;
        for (Job job : publishedThreads) {
            if (isBlank(job.getThreadsMediaId())) {
                skipped++;
                continue;
            }
            if (isBlank(job.getPillar())) {
                log.warn("Skipping Threads insights collection for job {} (threadsMedia {}): missing pillar metadata",
                        job.getId(), job.getThreadsMediaId());
                skipped++;
                continue;
            }
            try {
                ThreadsCredentialResolver.ResolvedCredentials credentials =
                        threadsCredentialResolver.resolveForJob(job, false);
                if (credentials.accessToken() == null || credentials.accessToken().isBlank()) {
                    String label = credentials.isGlobalFallback()
                            ? ThreadsCredentialResolver.GLOBAL_CREDENTIAL_LABEL
                            : "account " + credentials.handleOrLabel();
                    log.warn("Skipping Threads insights collection for job {} (threadsMedia {}): missing token for {}",
                            job.getId(), job.getThreadsMediaId(), label);
                    skipped++;
                    continue;
                }
                if (fetchAndRecordThreadsInsights(job, credentials)) {
                    collected++;
                } else {
                    failed++;
                }
            } catch (Exception e) {
                log.warn("Failed to resolve Threads credentials or collect insights for job {} (threadsMedia {}): {}",
                        job.getId(), job.getThreadsMediaId(), SecretRedactor.redact(e.getMessage()));
                failed++;
            }
        }
        return new CollectionResult(collected, skipped, failed);
    }

    public PostInsight recordManualInsight(PostInsight insight) {
        if (insight == null) {
            throw new IllegalArgumentException("Insight is required.");
        }
        if (insight.getJobId() != null) {
            Job job = jobRepository.findById(insight.getJobId())
                    .orElseThrow(() -> new IllegalArgumentException("Job not found: " + insight.getJobId()));
            if (isBlank(insight.getPillar())) {
                insight.setPillar(job.getPillar());
            }
            if (isBlank(insight.getTone())) {
                insight.setTone(job.getTone());
            }
            if (!"THREADS".equalsIgnoreCase(insight.getPlatform()) && insight.getInstagramAccountId() == null) {
                insight.setInstagramAccountId(job.getInstagramAccountId());
            }
            if ("THREADS".equalsIgnoreCase(insight.getPlatform()) && insight.getThreadsAccountId() == null) {
                insight.setThreadsAccountId(job.getThreadsAccountId());
            }
        }
        if (isBlank(insight.getPlatform())) {
            insight.setPlatform("INSTAGRAM");
        }
        if (isBlank(insight.getPillar())) {
            throw new IllegalArgumentException("A pillar is required for analytics insights.");
        }
        insight.setEngagementScore(computeEngagementScore(
                insight.getReach(), insight.getSaved(), insight.getShares(),
                insight.getLikes(), insight.getComments()));
        return insightRepository.save(insight);
    }

    public PostInsight recordManualInsight(CreatePostInsightRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        int impressions = requireNonNegative(request.impressions(), "impressions");
        int reach = requireNonNegative(request.reach(), "reach");
        int saved = requireNonNegative(request.saved(), "saved");
        int shares = requireNonNegative(request.shares(), "shares");
        int likes = requireNonNegative(request.likes(), "likes");
        int comments = requireNonNegative(request.comments(), "comments");

        UUID resolvedAccountId = request.instagramAccountId();
        if (request.jobId() != null) {
            Job job = jobRepository.findById(request.jobId())
                    .orElseThrow(() -> new IllegalArgumentException("Job not found: " + request.jobId()));
            UUID jobAccountId = job.getInstagramAccountId();
            if (resolvedAccountId != null && jobAccountId != null && !resolvedAccountId.equals(jobAccountId)) {
                throw new IllegalArgumentException(
                        "Supplied instagramAccountId '" + resolvedAccountId
                                + "' does not match job '" + request.jobId()
                                + "' account '" + jobAccountId + "'.");
            }
            if (resolvedAccountId == null) {
                resolvedAccountId = jobAccountId;
            }
        }

        PostInsight insight = new PostInsight();
        insight.setJobId(request.jobId());
        insight.setInstagramAccountId(resolvedAccountId);
        insight.setInstagramMediaId(request.instagramMediaId());
        insight.setPillar(request.pillar());
        insight.setTone(request.tone());
        insight.setImpressions(impressions);
        insight.setReach(reach);
        insight.setSaved(saved);
        insight.setShares(shares);
        insight.setLikes(likes);
        insight.setComments(comments);
        return recordManualInsight(insight);
    }

    private static int requireNonNegative(Integer value, String field) {
        if (value == null) {
            return 0;
        }
        if (value < 0) {
            throw new IllegalArgumentException("'" + field + "' must be >= 0.");
        }
        return value;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    public static double computeEngagementScore(int reach, int saved, int shares, int likes, int comments) {
        return computeEngagementScore((long) reach, saved, shares, likes, comments);
    }

    public static double computeEngagementScore(long reach, long saved, long shares, long likes, long comments) {
        double weighted = saved * 3.0 + shares * 4.0 + likes + comments * 2.0;
        return Math.round((weighted / Math.max(reach, 1L)) * 10000.0) / 100.0;
    }

    /**
     * Epsilon-greedy multi-armed bandit: 80% exploits the highest-performing pillar,
     * 20% explores other pillars to avoid local optima.
     */
    public String recommendNextPillar(List<String> candidates) {
        return recommendNextPillar(candidates, null);
    }

    public String recommendNextPillar(List<String> candidates, UUID instagramAccountId) {
        List<PostInsight> rows = findInsights(instagramAccountId, null, "INSTAGRAM");
        return recommendFromInsights(candidates, rows);
    }

    private String recommendFromInsights(List<String> candidates, List<PostInsight> rows) {
        List<String> pool = (candidates == null || candidates.isEmpty()) ? DEFAULT_PILLARS : candidates;
        if (rows.isEmpty() || random.nextDouble() < 0.20) {
            return pool.get(random.nextInt(pool.size()));
        }

        Map<String, DoubleSummaryStatistics> byPillar = rows.stream()
                .filter(i -> i.getPillar() != null && !i.getPillar().isBlank())
                .collect(Collectors.groupingBy(
                        PostInsight::getPillar,
                        Collectors.summarizingDouble(PostInsight::getEngagementScore)));

        return pool.stream()
                .max((a, b) -> Double.compare(
                        byPillar.getOrDefault(a, new DoubleSummaryStatistics()).getAverage(),
                        byPillar.getOrDefault(b, new DoubleSummaryStatistics()).getAverage()))
                .orElse(pool.get(0));
    }

    /**
     * Selects the single latest snapshot per unique post while preserving caller
     * order of first appearance. Dedupe key precedence: {@code jobId}, then
     * trimmed {@code instagramMediaId}, then row {@code id} (so orphan manual
     * rows with neither job nor media ID remain distinct).
     */
    public List<PostInsight> selectLatestSnapshotsPerPost(List<PostInsight> rows) {
        if (rows == null || rows.isEmpty()) {
            return List.of();
        }
        Map<String, PostInsight> latestByKey = new LinkedHashMap<>();
        for (PostInsight row : rows) {
            String key = postDedupeKey(row);
            PostInsight existing = latestByKey.get(key);
            if (existing == null || isNewerSnapshot(row, existing)) {
                latestByKey.put(key, row);
            }
        }
        return new ArrayList<>(latestByKey.values());
    }

    private static String postDedupeKey(PostInsight insight) {
        String platform = isBlank(insight.getPlatform())
                ? "INSTAGRAM"
                : insight.getPlatform().trim().toUpperCase(Locale.ROOT);
        if (insight.getJobId() != null) {
            return "INSTAGRAM".equals(platform)
                    ? "job:" + insight.getJobId()
                    : "job:" + insight.getJobId() + ":" + platform;
        }
        if ("THREADS".equals(platform) && !isBlank(insight.getThreadsMediaId())) {
            return "threads_media:" + insight.getThreadsMediaId().trim();
        }
        if (!isBlank(insight.getInstagramMediaId())) {
            return "media:" + insight.getInstagramMediaId().trim();
        }
        if (insight.getId() != null) {
            return "row:" + insight.getId();
        }
        return "obj:" + System.identityHashCode(insight);
    }

    private static boolean isNewerSnapshot(PostInsight candidate, PostInsight current) {
        Instant candidateTime = candidate.getCapturedAt() != null ? candidate.getCapturedAt() : Instant.MIN;
        Instant currentTime = current.getCapturedAt() != null ? current.getCapturedAt() : Instant.MIN;
        int timeCompare = candidateTime.compareTo(currentTime);
        if (timeCompare != 0) {
            return timeCompare > 0;
        }
        UUID candidateId = candidate.getId();
        UUID currentId = current.getId();
        if (candidateId == null && currentId == null) {
            return false;
        }
        if (candidateId == null) {
            return false;
        }
        if (currentId == null) {
            return true;
        }
        return candidateId.toString().compareTo(currentId.toString()) > 0;
    }

    public AnalyticsSummary getSummary() {
        return getSummary(null, null, null, null);
    }

    public AnalyticsSummary getSummary(UUID instagramAccountId) {
        return getSummary(instagramAccountId, null, null, null);
    }

    public AnalyticsSummary getSummary(
            UUID instagramAccountId,
            String from,
            String to,
            String tz) {
        return getSummary(instagramAccountId, from, to, tz, null);
    }

    public AnalyticsSummary getSummary(
            UUID instagramAccountId,
            String from,
            String to,
            String tz,
            String platform) {
        return getSummary(instagramAccountId, null, from, to, tz, platform);
    }

    public AnalyticsSummary getSummary(
            UUID instagramAccountId,
            UUID threadsAccountId,
            String from,
            String to,
            String tz,
            String platform) {
        DateWindow window = parseDateWindow(from, to, tz);
        String platformFilter = resolvePlatformFilter(instagramAccountId, threadsAccountId, platform);
        List<PostInsight> rows = filterByDateWindow(
                findInsights(instagramAccountId, threadsAccountId, platformFilter), window);
        List<PostInsight> latestRows = selectLatestSnapshotsPerPost(rows);

        // Preserve legacy all-row averages and totalSamples for backward compatibility (INV-2).
        Map<String, Double> avgByPillar = averageEngagementBy(rows, PostInsight::getPillar);
        Map<String, Double> avgByTone = averageEngagementBy(rows, PostInsight::getTone);

        Instant lastCollectedAt = rows.stream()
                .map(PostInsight::getCapturedAt)
                .filter(Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);

        MetricTotals totals = computeTotals(latestRows);
        MetricAverages averages = computeAverages(latestRows);
        Map<String, GroupMetrics> pillarMetrics = computeGroupMetrics(latestRows, PostInsight::getPillar);
        Map<String, GroupMetrics> toneMetrics = computeGroupMetrics(latestRows, PostInsight::getTone);
        Map<UUID, Job> jobsById = loadJobsById(latestRows);
        Map<String, GroupMetrics> formatMetrics = computeGroupMetrics(
                latestRows,
                insight -> {
                    if ("THREADS".equalsIgnoreCase(insight.getPlatform())) {
                        return "THREADS";
                    }
                    Job job = insight.getJobId() != null ? jobsById.get(insight.getJobId()) : null;
                    if (job == null) {
                        return "UNKNOWN";
                    }
                    return MediaFormat.defaultIfNull(job.getMediaFormat());
                });

        return new AnalyticsSummary(
                rows.size(),
                avgByPillar,
                avgByTone,
                recommendFromInsights(DEFAULT_PILLARS, rows),
                latestRows.size(),
                lastCollectedAt,
                totals,
                averages,
                pillarMetrics,
                toneMetrics,
                formatMetrics);
    }

    /**
     * Computes daily cumulative buckets using each unique post's latest snapshot
     * captured strictly before that bucket's end ({@code [start, end)} in {@code tz}),
     * so duplicate snapshots or carried-forward days never double-count posts.
     */
    public List<TrendBucket> getTrends(
            UUID instagramAccountId,
            String from,
            String to,
            String tz) {
        return getTrends(instagramAccountId, from, to, tz, null);
    }

    public List<TrendBucket> getTrends(
            UUID instagramAccountId,
            String from,
            String to,
            String tz,
            String platform) {
        return getTrends(instagramAccountId, null, from, to, tz, platform);
    }

    public List<TrendBucket> getTrends(
            UUID instagramAccountId,
            UUID threadsAccountId,
            String from,
            String to,
            String tz,
            String platform) {
        DateWindow explicitWindow = parseDateWindow(from, to, tz);
        String platformFilter = resolvePlatformFilter(instagramAccountId, threadsAccountId, platform);
        ZoneId zone = explicitWindow != null ? explicitWindow.zone() : TimestampParser.parseZoneIdOrUtc(tz);

        LocalDate startDate;
        LocalDate endExclusive;
        if (explicitWindow == null) {
            LocalDate today = LocalDate.now(zone);
            startDate = today.minusDays(DEFAULT_TREND_DAYS - 1L);
            endExclusive = today.plusDays(1L);
        } else {
            startDate = explicitWindow.from().atZone(zone).toLocalDate();
            var toZoned = explicitWindow.to().atZone(zone);
            endExclusive = toZoned.toLocalTime().equals(LocalTime.MIDNIGHT)
                    ? toZoned.toLocalDate()
                    : toZoned.toLocalDate().plusDays(1L);
            if (!startDate.isBefore(endExclusive)) {
                endExclusive = startDate.plusDays(1L);
            }
        }

        long bucketCount = ChronoUnit.DAYS.between(startDate, endExclusive);
        if (bucketCount > MAX_TREND_DAYS) {
            throw new IllegalArgumentException(
                    "Trend range cannot exceed " + MAX_TREND_DAYS + " days.");
        }

        Instant finalBucketEnd = endExclusive.atStartOfDay(zone).toInstant();
        List<PostInsight> candidates = findInsights(instagramAccountId, threadsAccountId, platformFilter).stream()
                .filter(row -> row.getCapturedAt() != null && row.getCapturedAt().isBefore(finalBucketEnd))
                .sorted(Comparator
                        .comparing(PostInsight::getCapturedAt)
                        .thenComparing(row -> row.getId() != null ? row.getId().toString() : ""))
                .toList();

        Map<String, PostInsight> runningLatest = new LinkedHashMap<>();
        int cursor = 0;
        List<TrendBucket> buckets = new ArrayList<>((int) bucketCount);
        for (LocalDate day = startDate; day.isBefore(endExclusive); day = day.plusDays(1)) {
            Instant bucketEnd = day.plusDays(1).atStartOfDay(zone).toInstant();
            while (cursor < candidates.size() && candidates.get(cursor).getCapturedAt().isBefore(bucketEnd)) {
                PostInsight next = candidates.get(cursor++);
                String key = postDedupeKey(next);
                PostInsight existing = runningLatest.get(key);
                if (existing == null || isNewerSnapshot(next, existing)) {
                    runningLatest.put(key, next);
                }
            }

            List<PostInsight> active = new ArrayList<>(runningLatest.values());
            MetricTotals totals = computeTotals(active);
            MetricAverages averages = computeAverages(active);
            buckets.add(new TrendBucket(
                    day.toString(),
                    active.size(),
                    totals.views(),
                    totals.reach(),
                    totals.likes(),
                    totals.comments(),
                    totals.saved(),
                    totals.shares(),
                    averages.engagementScore()));
        }
        return buckets;
    }

    private MetricTotals computeTotals(List<PostInsight> latestRows) {
        if (latestRows.isEmpty()) {
            return MetricTotals.empty();
        }
        long views = 0L;
        long reach = 0L;
        long likes = 0L;
        long comments = 0L;
        long saved = 0L;
        long shares = 0L;
        for (PostInsight row : latestRows) {
            views += Math.max(row.getImpressions(), 0);
            reach += Math.max(row.getReach(), 0);
            likes += Math.max(row.getLikes(), 0);
            comments += Math.max(row.getComments(), 0);
            saved += Math.max(row.getSaved(), 0);
            shares += Math.max(row.getShares(), 0);
        }
        return new MetricTotals(
                views,
                reach,
                likes,
                comments,
                saved,
                shares,
                computeEngagementScore(reach, saved, shares, likes, comments));
    }

    private MetricAverages computeAverages(List<PostInsight> latestRows) {
        if (latestRows.isEmpty()) {
            return MetricAverages.empty();
        }
        double count = latestRows.size();
        double views = 0.0;
        double reach = 0.0;
        double likes = 0.0;
        double comments = 0.0;
        double saved = 0.0;
        double shares = 0.0;
        double engagementScore = 0.0;
        for (PostInsight row : latestRows) {
            views += Math.max(row.getImpressions(), 0);
            reach += Math.max(row.getReach(), 0);
            likes += Math.max(row.getLikes(), 0);
            comments += Math.max(row.getComments(), 0);
            saved += Math.max(row.getSaved(), 0);
            shares += Math.max(row.getShares(), 0);
            engagementScore += row.getEngagementScore();
        }
        return new MetricAverages(
                roundTwoDecimals(views / count),
                roundTwoDecimals(reach / count),
                roundTwoDecimals(likes / count),
                roundTwoDecimals(comments / count),
                roundTwoDecimals(saved / count),
                roundTwoDecimals(shares / count),
                roundTwoDecimals(engagementScore / count));
    }

    private Map<String, GroupMetrics> computeGroupMetrics(
            List<PostInsight> latestRows,
            Function<PostInsight, String> keyExtractor) {
        Map<String, List<PostInsight>> grouped = latestRows.stream()
                .filter(insight -> !isBlank(keyExtractor.apply(insight)))
                .collect(Collectors.groupingBy(
                        keyExtractor,
                        LinkedHashMap::new,
                        Collectors.toList()));

        Map<String, GroupMetrics> result = new LinkedHashMap<>();
        grouped.forEach((key, groupRows) -> {
            MetricAverages avg = computeAverages(groupRows);
            result.put(key, new GroupMetrics(
                    groupRows.size(),
                    avg.views(),
                    avg.reach(),
                    avg.likes(),
                    avg.comments(),
                    avg.saved(),
                    avg.shares(),
                    avg.engagementScore()));
        });
        return result;
    }

    /**
     * Returns latest deduplicated snapshots joined with {@link Job} metadata.
     * Orphaned insights (null or deleted {@code jobId}) remain in the result
     * with nullable job fields instead of being dropped or failing.
     */
    public List<AnalyticsPostRow> getPostMetrics(
            UUID instagramAccountId,
            String pillar,
            String tone,
            String mediaFormat,
            String sort,
            String dir,
            String from,
            String to,
            String tz) {
        return getPostMetrics(instagramAccountId, pillar, tone, mediaFormat, sort, dir, from, to, tz, null);
    }

    public List<AnalyticsPostRow> getPostMetrics(
            UUID instagramAccountId,
            String pillar,
            String tone,
            String mediaFormat,
            String sort,
            String dir,
            String from,
            String to,
            String tz,
            String platform) {
        return getPostMetrics(instagramAccountId, null, pillar, tone, mediaFormat, sort, dir, from, to, tz, platform);
    }

    public List<AnalyticsPostRow> getPostMetrics(
            UUID instagramAccountId,
            UUID threadsAccountId,
            String pillar,
            String tone,
            String mediaFormat,
            String sort,
            String dir,
            String from,
            String to,
            String tz,
            String platform) {
        DateWindow window = parseDateWindow(from, to, tz);
        String formatFilter = parseOptionalMediaFormatFilter(mediaFormat);
        String platformFilter = resolvePlatformFilter(instagramAccountId, threadsAccountId, platform);
        String sortKey = parsePostSortKey(sort);
        boolean ascending = parseSortDirectionAscending(dir);
        String pillarFilter = isBlank(pillar) ? null : pillar.trim();
        String toneFilter = isBlank(tone) ? null : tone.trim();

        List<PostInsight> rows = filterByDateWindow(
                findInsights(instagramAccountId, threadsAccountId, platformFilter), window);
        List<PostInsight> latestRows = selectLatestSnapshotsPerPost(rows);
        if (latestRows.isEmpty()) {
            return List.of();
        }

        Map<UUID, Job> jobsById = loadJobsById(latestRows);

        List<AnalyticsPostRow> mapped = new ArrayList<>(latestRows.size());
        for (PostInsight row : latestRows) {
            Job job = row.getJobId() != null ? jobsById.get(row.getJobId()) : null;
            String resolvedFormat = job != null ? MediaFormat.defaultIfNull(job.getMediaFormat()) : null;
            if (pillarFilter != null && !pillarFilter.equals(row.getPillar())) {
                continue;
            }
            if (toneFilter != null && !toneFilter.equals(row.getTone())) {
                continue;
            }
            if (formatFilter != null && !formatFilter.equals(resolvedFormat)) {
                continue;
            }
            mapped.add(new AnalyticsPostRow(
                    row.getId(),
                    row.getJobId(),
                    row.getInstagramAccountId(),
                    row.getInstagramMediaId(),
                    job != null ? job.getTopic() : null,
                    resolvedFormat,
                    resolveThumbnailUrl(job),
                    row.getPillar(),
                    row.getTone(),
                    resolvePublishedAt(job),
                    row.getCapturedAt(),
                    Math.max(row.getImpressions(), 0),
                    Math.max(row.getReach(), 0),
                    Math.max(row.getLikes(), 0),
                    Math.max(row.getComments(), 0),
                    Math.max(row.getSaved(), 0),
                    Math.max(row.getShares(), 0),
                    row.getEngagementScore(),
                    isBlank(row.getPlatform()) ? "INSTAGRAM" : row.getPlatform().trim().toUpperCase(Locale.ROOT),
                    row.getThreadsAccountId(),
                    row.getThreadsMediaId()));
        }

        Comparator<AnalyticsPostRow> comparator = buildPostComparator(sortKey, ascending);
        mapped.sort(comparator);
        return mapped;
    }

    public DateWindow parseDateWindow(String from, String to, String tz) {
        boolean hasFrom = !isBlank(from);
        boolean hasTo = !isBlank(to);
        if (!hasFrom && !hasTo) {
            // Still validate explicit tz when provided so bad callers fail loudly.
            if (!isBlank(tz)) {
                TimestampParser.parseZoneIdOrUtc(tz);
            }
            return null;
        }
        if (hasFrom != hasTo) {
            throw new IllegalArgumentException(
                    "Both 'from' and 'to' query parameters are required when filtering by date range.");
        }
        ZoneId zone = TimestampParser.parseZoneIdOrUtc(tz);
        Instant start = TimestampParser.parseRangeBound(from, "from", zone);
        Instant end = TimestampParser.parseRangeBound(to, "to", zone);
        if (!start.isBefore(end)) {
            throw new IllegalArgumentException("'from' must be strictly before 'to'.");
        }
        return new DateWindow(start, end, zone);
    }

    public List<PostInsight> filterByDateWindow(List<PostInsight> rows, DateWindow window) {
        if (window == null || rows.isEmpty()) {
            return rows;
        }
        return rows.stream()
                .filter(row -> {
                    Instant captured = row.getCapturedAt();
                    return captured != null && !captured.isBefore(window.from()) && captured.isBefore(window.to());
                })
                .toList();
    }

    private static String resolvePlatformFilter(UUID instagramAccountId, UUID threadsAccountId, String rawPlatform) {
        if (instagramAccountId != null && threadsAccountId != null) {
            throw new IllegalArgumentException(
                    "Cannot combine 'instagramAccountId' and 'threadsAccountId' in the same query.");
        }
        String normalized;
        if (isBlank(rawPlatform)) {
            // Default unscoped analytics queries to INSTAGRAM to preserve backward compatibility (REQ-14).
            normalized = threadsAccountId != null ? "THREADS" : "INSTAGRAM";
        } else {
            normalized = rawPlatform.trim().toUpperCase(Locale.ROOT);
            if (!"INSTAGRAM".equals(normalized) && !"THREADS".equals(normalized) && !"ALL".equals(normalized)) {
                throw new IllegalArgumentException(
                        "Invalid 'platform' value '" + rawPlatform.trim()
                                + "'. Supported values: INSTAGRAM, THREADS, ALL.");
            }
        }
        if (instagramAccountId != null && "THREADS".equals(normalized)) {
            throw new IllegalArgumentException(
                    "Cannot combine 'instagramAccountId' with platform=THREADS. Use 'threadsAccountId' instead.");
        }
        if (threadsAccountId != null && "INSTAGRAM".equals(normalized)) {
            throw new IllegalArgumentException(
                    "Cannot combine 'threadsAccountId' with platform=INSTAGRAM. Use 'instagramAccountId' instead.");
        }
        return "ALL".equals(normalized) ? null : normalized;
    }

    private static String parseOptionalMediaFormatFilter(String raw) {
        if (isBlank(raw)) {
            return null;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        for (MediaFormat format : MediaFormat.values()) {
            if (format.name().equals(normalized)) {
                return format.name();
            }
        }
        throw new IllegalArgumentException(
                "Invalid 'mediaFormat' value '" + raw.trim()
                        + "'. Supported values: CAROUSEL, SINGLE_IMAGE, STORY, REEL, THREADS_TEXT.");
    }

    private static String parsePostSortKey(String raw) {
        if (isBlank(raw)) {
            return "capturedAt";
        }
        return switch (raw.trim()) {
            case "capturedAt", "views", "reach", "likes", "comments", "saved", "shares", "engagementScore" -> raw.trim();
            default -> throw new IllegalArgumentException(
                    "Invalid 'sort' value '" + raw.trim()
                            + "'. Supported values: capturedAt, views, reach, likes, comments, saved, shares, engagementScore.");
        };
    }

    private static boolean parseSortDirectionAscending(String raw) {
        if (isBlank(raw)) {
            return false;
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        if ("asc".equals(normalized)) {
            return true;
        }
        if ("desc".equals(normalized)) {
            return false;
        }
        throw new IllegalArgumentException(
                "Invalid 'dir' value '" + raw.trim() + "'. Supported values: asc, desc.");
    }

    private static Comparator<AnalyticsPostRow> buildPostComparator(String sortKey, boolean ascending) {
        Comparator<AnalyticsPostRow> primary = switch (sortKey) {
            case "views" -> Comparator.comparingInt(AnalyticsPostRow::views);
            case "reach" -> Comparator.comparingInt(AnalyticsPostRow::reach);
            case "likes" -> Comparator.comparingInt(AnalyticsPostRow::likes);
            case "comments" -> Comparator.comparingInt(AnalyticsPostRow::comments);
            case "saved" -> Comparator.comparingInt(AnalyticsPostRow::saved);
            case "shares" -> Comparator.comparingInt(AnalyticsPostRow::shares);
            case "engagementScore" -> Comparator.comparingDouble(AnalyticsPostRow::engagementScore);
            case "capturedAt" -> Comparator.comparing(
                    row -> row.capturedAt() != null ? row.capturedAt() : Instant.MIN);
            default -> Comparator.comparing(
                    row -> row.capturedAt() != null ? row.capturedAt() : Instant.MIN);
        };
        Comparator<AnalyticsPostRow> ordered = ascending ? primary : primary.reversed();
        return ordered
                .thenComparing(
                        row -> row.capturedAt() != null ? row.capturedAt() : Instant.MIN,
                        Comparator.reverseOrder())
                .thenComparing(
                        row -> row.id() != null ? row.id().toString() : "",
                        Comparator.reverseOrder());
    }

    private static String resolveThumbnailUrl(Job job) {
        if (job == null) {
            return null;
        }
        if (job.getImageUrls() != null) {
            for (String url : job.getImageUrls()) {
                if (!isBlank(url)) {
                    return url.trim();
                }
            }
        }
        if (!isBlank(job.getCoverUrl())) {
            return job.getCoverUrl().trim();
        }
        return null;
    }

    private static Instant resolvePublishedAt(Job job) {
        if (job == null) {
            return null;
        }
        return job.getScheduledAt() != null ? job.getScheduledAt() : job.getCreatedAt();
    }

    private Map<UUID, Job> loadJobsById(List<PostInsight> insights) {
        Set<UUID> jobIds = insights.stream()
                .map(PostInsight::getJobId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<UUID, Job> jobsById = new HashMap<>();
        if (!jobIds.isEmpty()) {
            for (Job job : jobRepository.findAllById(jobIds)) {
                jobsById.put(job.getId(), job);
            }
        }
        return jobsById;
    }

    private List<PostInsight> findInsights(UUID instagramAccountId, UUID threadsAccountId, String platformFilter) {
        List<PostInsight> rows;
        if (threadsAccountId != null) {
            rows = insightRepository.findByThreadsAccountId(threadsAccountId);
        } else if (instagramAccountId != null) {
            rows = insightRepository.findByInstagramAccountId(instagramAccountId);
        } else {
            rows = insightRepository.findAll();
        }
        if (platformFilter == null) {
            return rows;
        }
        return rows.stream()
                .filter(row -> {
                    String effective = isBlank(row.getPlatform())
                            ? "INSTAGRAM"
                            : row.getPlatform().trim().toUpperCase(Locale.ROOT);
                    return platformFilter.equals(effective);
                })
                .toList();
    }

    private Map<String, Double> averageEngagementBy(
            List<PostInsight> insights,
            Function<PostInsight, String> keyExtractor) {
        Map<String, Double> rawAverages = insights.stream()
                .filter(insight -> {
                    String key = keyExtractor.apply(insight);
                    return key != null && !key.isBlank();
                })
                .collect(Collectors.groupingBy(
                        keyExtractor,
                        LinkedHashMap::new,
                        Collectors.averagingDouble(PostInsight::getEngagementScore)));

        Map<String, Double> rounded = new LinkedHashMap<>();
        rawAverages.forEach((key, avg) -> rounded.put(key, roundTwoDecimals(avg)));
        return rounded;
    }

    private static double roundTwoDecimals(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private boolean fetchAndRecordInsights(Job job, InstagramCredentialResolver.ResolvedCredentials credentials) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> resp = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/{mediaId}/insights")
                            .queryParam("metric", "views,reach,saved,shares")
                            .queryParam("access_token", "{accessToken}")
                            .build(Map.of(
                                    "mediaId", job.getInstagramMediaId(),
                                    "accessToken", credentials.accessToken())))
                    .retrieve()
                    .body(Map.class);

            if (resp == null || !(resp.get("data") instanceof List<?> dataList)) {
                return false;
            }
            PostInsight insight = new PostInsight();
            insight.setJobId(job.getId());
            insight.setInstagramAccountId(job.getInstagramAccountId());
            insight.setInstagramMediaId(job.getInstagramMediaId());
            insight.setPillar(job.getPillar());
            insight.setTone(job.getTone());

            for (Object item : dataList) {
                if (item instanceof Map<?, ?> metric) {
                    String name = String.valueOf(metric.get("name"));
                    int val = extractMetricValue(metric.get("values"));
                    switch (name) {
                        // Graph API v22+ replaced deprecated "impressions" with unified "views";
                        // persist into the existing impressions column to avoid a breaking migration.
                        case "views", "impressions" -> insight.setImpressions(val);
                        case "reach" -> insight.setReach(val);
                        case "saved" -> insight.setSaved(val);
                        case "shares" -> insight.setShares(val);
                        default -> {}
                    }
                }
            }
            fetchMediaEngagementCounts(job.getInstagramMediaId(), credentials, insight);
            recordManualInsight(insight);
            return true;
        } catch (Exception e) {
            String accountLabel = credentials.isGlobalFallback()
                    ? InstagramCredentialResolver.GLOBAL_CREDENTIAL_LABEL
                    : credentials.handleOrLabel();
            log.warn("Failed to fetch insights for media {} (account={}): {}",
                    job.getInstagramMediaId(), accountLabel, SecretRedactor.redact(e.getMessage()));
            return false;
        }
    }

    private void fetchMediaEngagementCounts(
            String mediaId,
            InstagramCredentialResolver.ResolvedCredentials credentials,
            PostInsight insight) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> mediaResp = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/{mediaId}")
                            .queryParam("fields", "like_count,comments_count")
                            .queryParam("access_token", "{accessToken}")
                            .build(Map.of(
                                    "mediaId", mediaId,
                                    "accessToken", credentials.accessToken())))
                    .retrieve()
                    .body(Map.class);
            if (mediaResp == null) {
                return;
            }
            if (mediaResp.get("like_count") instanceof Number likes) {
                insight.setLikes(Math.max(likes.intValue(), 0));
            }
            if (mediaResp.get("comments_count") instanceof Number comments) {
                insight.setComments(Math.max(comments.intValue(), 0));
            }
        } catch (Exception e) {
            String accountLabel = credentials.isGlobalFallback()
                    ? InstagramCredentialResolver.GLOBAL_CREDENTIAL_LABEL
                    : credentials.handleOrLabel();
            log.warn("Could not fetch like/comment counts for media {} (account={}): {}",
                    mediaId, accountLabel, SecretRedactor.redact(e.getMessage()));
        }
    }

    private boolean fetchAndRecordThreadsInsights(
            Job job,
            ThreadsCredentialResolver.ResolvedCredentials credentials) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> resp = threadsRestClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/{threadsMediaId}/insights")
                            .queryParam("metric", "views,likes,replies,reposts,quotes,shares")
                            .queryParam("access_token", "{accessToken}")
                            .build(Map.of(
                                    "threadsMediaId", job.getThreadsMediaId(),
                                    "accessToken", credentials.accessToken())))
                    .retrieve()
                    .body(Map.class);

            if (resp == null || !(resp.get("data") instanceof List<?> dataList)) {
                return false;
            }
            PostInsight insight = new PostInsight();
            insight.setPlatform("THREADS");
            insight.setJobId(job.getId());
            insight.setThreadsAccountId(
                    job.getThreadsAccountId() != null ? job.getThreadsAccountId() : credentials.accountIdOrNull());
            insight.setThreadsMediaId(job.getThreadsMediaId());
            insight.setPillar(job.getPillar());
            insight.setTone(job.getTone());

            int views = 0;
            int likes = 0;
            int replies = 0;
            int reposts = 0;
            int quotes = 0;
            int shares = 0;

            for (Object item : dataList) {
                if (item instanceof Map<?, ?> metric) {
                    String name = String.valueOf(metric.get("name"));
                    int val = extractThreadsMetricValue(metric);
                    switch (name) {
                        case "views" -> views = Math.max(val, 0);
                        case "likes" -> likes = Math.max(val, 0);
                        case "replies" -> replies = Math.max(val, 0);
                        case "reposts" -> reposts = Math.max(val, 0);
                        case "quotes" -> quotes = Math.max(val, 0);
                        case "shares" -> shares = Math.max(val, 0);
                        default -> {}
                    }
                }
            }

            insight.setImpressions(views);
            insight.setReach(views);
            insight.setLikes(likes);
            insight.setComments(replies);
            insight.setShares(reposts + quotes + shares);
            insight.setSaved(0);
            recordManualInsight(insight);
            return true;
        } catch (Exception e) {
            String accountLabel = credentials.isGlobalFallback()
                    ? ThreadsCredentialResolver.GLOBAL_CREDENTIAL_LABEL
                    : credentials.handleOrLabel();
            log.warn("Failed to fetch Threads insights for media {} (account={}): {}",
                    job.getThreadsMediaId(), accountLabel, SecretRedactor.redact(e.getMessage()));
            return false;
        }
    }

    private int extractThreadsMetricValue(Map<?, ?> metric) {
        if (metric.get("values") instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> first) {
            Object val = first.get("value");
            if (val instanceof Number n) return n.intValue();
        }
        if (metric.get("total_value") instanceof Map<?, ?> totalMap) {
            Object val = totalMap.get("value");
            if (val instanceof Number n) return n.intValue();
        }
        return 0;
    }

    private int extractMetricValue(Object valuesObj) {
        if (valuesObj instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> first) {
            Object val = first.get("value");
            if (val instanceof Number n) return n.intValue();
        }
        return 0;
    }

    public record MetricTotals(
            long views,
            long reach,
            long likes,
            long comments,
            long saved,
            long shares,
            double engagementScore) {
        public static MetricTotals empty() {
            return new MetricTotals(0L, 0L, 0L, 0L, 0L, 0L, 0.0);
        }
    }

    public record MetricAverages(
            double views,
            double reach,
            double likes,
            double comments,
            double saved,
            double shares,
            double engagementScore) {
        public static MetricAverages empty() {
            return new MetricAverages(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        }
    }

    public record GroupMetrics(
            int postCount,
            double avgViews,
            double avgReach,
            double avgLikes,
            double avgComments,
            double avgSaved,
            double avgShares,
            double avgEngagementScore) {
    }

    public record AnalyticsSummary(
            int totalSamples,
            Map<String, Double> avgEngagementByPillar,
            Map<String, Double> avgEngagementByTone,
            String recommendedPillar,
            int totalPosts,
            Instant lastCollectedAt,
            MetricTotals totals,
            MetricAverages averages,
            Map<String, GroupMetrics> pillarMetrics,
            Map<String, GroupMetrics> toneMetrics,
            Map<String, GroupMetrics> formatMetrics) {
    }

    public record TrendBucket(
            String date,
            int postCount,
            long views,
            long reach,
            long likes,
            long comments,
            long saved,
            long shares,
            double avgEngagementScore) {
    }

    public record DateWindow(Instant from, Instant to, ZoneId zone) {
    }

    public record AnalyticsPostRow(
            UUID id,
            UUID jobId,
            UUID instagramAccountId,
            String instagramMediaId,
            String topic,
            String mediaFormat,
            String thumbnailUrl,
            String pillar,
            String tone,
            Instant publishedAt,
            Instant capturedAt,
            int views,
            int reach,
            int likes,
            int comments,
            int saved,
            int shares,
            double engagementScore,
            String platform,
            UUID threadsAccountId,
            String threadsMediaId) {
    }

    public record CollectionResult(int collected, int skipped, int failed) {
    }
}
