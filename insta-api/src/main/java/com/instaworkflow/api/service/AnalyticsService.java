package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.dto.CreatePostInsightRequest;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.DoubleSummaryStatistics;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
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

    private final JobRepository jobRepository;
    private final PostInsightRepository insightRepository;
    private final InstagramCredentialResolver credentialResolver;
    private final RestClient restClient;
    private final boolean enabled;
    private final Random random = new Random();

    @Autowired
    public AnalyticsService(
            JobRepository jobRepository,
            PostInsightRepository insightRepository,
            InstagramProperties instagramProperties,
            InstagramCredentialResolver credentialResolver,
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
                enabled);
    }

    public AnalyticsService(
            JobRepository jobRepository,
            PostInsightRepository insightRepository,
            InstagramCredentialResolver credentialResolver,
            RestClient restClient,
            boolean enabled) {
        this.jobRepository = jobRepository;
        this.insightRepository = insightRepository;
        this.credentialResolver = credentialResolver;
        this.restClient = restClient;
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
            if (insight.getInstagramAccountId() == null) {
                insight.setInstagramAccountId(job.getInstagramAccountId());
            }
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
        List<PostInsight> rows = findInsights(instagramAccountId);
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
        if (insight.getJobId() != null) {
            return "job:" + insight.getJobId();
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
        return getSummary(null);
    }

    public AnalyticsSummary getSummary(UUID instagramAccountId) {
        List<PostInsight> rows = findInsights(instagramAccountId);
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
                toneMetrics);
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

    private List<PostInsight> findInsights(UUID instagramAccountId) {
        return instagramAccountId == null
                ? insightRepository.findAll()
                : insightRepository.findByInstagramAccountId(instagramAccountId);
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
            Map<String, GroupMetrics> toneMetrics) {
    }

    public record CollectionResult(int collected, int skipped, int failed) {
    }
}
