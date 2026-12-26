package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.DoubleSummaryStatistics;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AnalyticsService {

    private static final Logger log = LoggerFactory.getLogger(AnalyticsService.class);
    private static final List<String> DEFAULT_PILLARS = List.of("Go Bites", "Rust Systems", "AI Systems", "DevOps");

    private final JobRepository jobRepository;
    private final PostInsightRepository insightRepository;
    private final InstagramProperties instagramProperties;
    private final RestClient restClient;
    private final boolean enabled;
    private final Random random = new Random();

    public AnalyticsService(
            JobRepository jobRepository,
            PostInsightRepository insightRepository,
            InstagramProperties instagramProperties,
            @Value("${app.analytics.enabled:false}") boolean enabled) {
        this.jobRepository = jobRepository;
        this.insightRepository = insightRepository;
        this.instagramProperties = instagramProperties;
        this.enabled = enabled;
        this.restClient = RestClient.builder()
                .baseUrl(instagramProperties.getApiUrl() != null && !instagramProperties.getApiUrl().isBlank()
                        ? instagramProperties.getApiUrl().trim()
                        : InstagramProperties.DEFAULT_API_URL)
                .build();
    }

    @Scheduled(fixedDelay = 3600000)
    public void collectInsightsForPublishedJobs() {
        if (!enabled) {
            return;
        }
        String token = instagramProperties.getAccess().getToken();
        if (token == null || token.isBlank()) {
            return;
        }
        List<Job> published = jobRepository.findByStatus(JobStatus.PUBLISHED);
        for (Job job : published) {
            if (job.getInstagramMediaId() == null || job.getInstagramMediaId().isBlank()) {
                continue;
            }
            fetchAndRecordInsights(job, token);
        }
    }

    public PostInsight recordManualInsight(PostInsight insight) {
        insight.setEngagementScore(computeEngagementScore(
                insight.getReach(), insight.getSaved(), insight.getShares(),
                insight.getLikes(), insight.getComments()));
        return insightRepository.save(insight);
    }

    public static double computeEngagementScore(int reach, int saved, int shares, int likes, int comments) {
        double weighted = saved * 3.0 + shares * 4.0 + likes + comments * 2.0;
        return Math.round((weighted / Math.max(reach, 1)) * 10000.0) / 100.0;
    }

    /**
     * Epsilon-greedy multi-armed bandit: 80% exploits the highest-performing pillar,
     * 20% explores other pillars to avoid local optima.
     */
    public String recommendNextPillar(List<String> candidates) {
        List<String> pool = (candidates == null || candidates.isEmpty()) ? DEFAULT_PILLARS : candidates;
        List<PostInsight> all = insightRepository.findAll();
        if (all.isEmpty() || random.nextDouble() < 0.20) {
            return pool.get(random.nextInt(pool.size()));
        }

        Map<String, DoubleSummaryStatistics> byPillar = all.stream()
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

    public AnalyticsSummary getSummary() {
        List<PostInsight> all = insightRepository.findAll();
        Map<String, Double> avgByPillar = averageEngagementBy(all, PostInsight::getPillar);
        Map<String, Double> avgByTone = averageEngagementBy(all, PostInsight::getTone);
        return new AnalyticsSummary(all.size(), avgByPillar, avgByTone, recommendNextPillar(DEFAULT_PILLARS));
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

    private void fetchAndRecordInsights(Job job, String token) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> resp = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/{mediaId}/insights")
                            .queryParam("metric", "impressions,reach,saved,shares")
                            .queryParam("access_token", token)
                            .build(job.getInstagramMediaId()))
                    .retrieve()
                    .body(Map.class);

            if (resp == null || !(resp.get("data") instanceof List<?> dataList)) {
                return;
            }
            PostInsight insight = new PostInsight();
            insight.setJobId(job.getId());
            insight.setInstagramMediaId(job.getInstagramMediaId());
            insight.setPillar(job.getPillar());
            insight.setTone(job.getTone());

            for (Object item : dataList) {
                if (item instanceof Map<?, ?> metric) {
                    String name = String.valueOf(metric.get("name"));
                    int val = extractMetricValue(metric.get("values"));
                    switch (name) {
                        case "impressions" -> insight.setImpressions(val);
                        case "reach" -> insight.setReach(val);
                        case "saved" -> insight.setSaved(val);
                        case "shares" -> insight.setShares(val);
                        default -> {}
                    }
                }
            }
            recordManualInsight(insight);
        } catch (Exception e) {
            log.warn("Failed to fetch insights for media {}: {}", job.getInstagramMediaId(), e.getMessage());
        }
    }

    private int extractMetricValue(Object valuesObj) {
        if (valuesObj instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> first) {
            Object val = first.get("value");
            if (val instanceof Number n) return n.intValue();
        }
        return 0;
    }

    public record AnalyticsSummary(
            int totalSamples,
            Map<String, Double> avgEngagementByPillar,
            Map<String, Double> avgEngagementByTone,
            String recommendedPillar) {
    }
}
