package com.instaworkflow.api;

import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.service.AnalyticsService;
import com.instaworkflow.api.service.InstagramCredentialResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.WebApplicationContext;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class AnalyticsSummaryTests {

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

    @Autowired
    private PostInsightRepository postInsightRepository;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private AnalyticsService analyticsService;

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        postInsightRepository.deleteAll();
        jobRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    private void saveInsight(String pillar, String tone, double engagementScore) {
        PostInsight insight = new PostInsight();
        insight.setPillar(pillar);
        insight.setTone(tone);
        insight.setEngagementScore(engagementScore);
        postInsightRepository.saveAndFlush(insight);
    }

    @Test
    void optionsPreflightOnSummaryAllowsWildcardCors() throws Exception {
        mockMvc.perform(options("/api/v1/analytics/summary")
                        .header("Origin", "http://localhost:3000")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"));
    }

    @Test
    void summaryExcludesNullAndBlankKeysPreservesCasingRoundsAndCountsAllRows() throws Exception {
        // Go Bites avg: (10.0 + 10.0 + 11.0) / 3 = 10.3333... -> 10.33
        saveInsight("Go Bites", "educational", 10.0);
        saveInsight("Go Bites", "educational", 10.0);
        saveInsight("Go Bites", "Educational", 11.0);

        // Separate casing must remain distinct verbatim
        saveInsight("go bites", "deep-dive", 15.666);

        // Null and blank pillar/tone rows still count in totalSamples
        saveInsight(null, "deep-dive", 14.334);
        saveInsight("   ", null, 99.0);
        saveInsight("Rust Systems", "   ", 12.126);
        saveInsight("Rust Systems", "", 12.126);

        AnalyticsService.AnalyticsSummary summary = analyticsService.getSummary();

        assertThat(summary.totalSamples()).isEqualTo(8);
        assertThat(summary.avgEngagementByPillar())
                .containsOnlyKeys("Go Bites", "go bites", "Rust Systems");
        assertThat(summary.avgEngagementByPillar().get("Go Bites")).isEqualTo(10.33);
        assertThat(summary.avgEngagementByPillar().get("go bites")).isEqualTo(15.67);
        assertThat(summary.avgEngagementByPillar().get("Rust Systems")).isEqualTo(12.13);

        assertThat(summary.avgEngagementByTone())
                .containsOnlyKeys("educational", "Educational", "deep-dive");
        assertThat(summary.avgEngagementByTone().get("educational")).isEqualTo(10.0);
        assertThat(summary.avgEngagementByTone().get("Educational")).isEqualTo(11.0);
        assertThat(summary.avgEngagementByTone().get("deep-dive")).isEqualTo(15.0);

        assertThat(summary.recommendedPillar()).isNotBlank();
        assertThat(DEFAULT_PILLARS).contains(summary.recommendedPillar());

        mockMvc.perform(get("/api/v1/analytics/summary")
                        .header("Origin", "http://localhost:3000"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "*"))
                .andExpect(jsonPath("$.totalSamples", is(8)))
                .andExpect(jsonPath("$.avgEngagementByPillar['Go Bites']", is(10.33)))
                .andExpect(jsonPath("$.avgEngagementByPillar['go bites']", is(15.67)))
                .andExpect(jsonPath("$.avgEngagementByTone['educational']", is(10.0)))
                .andExpect(jsonPath("$.avgEngagementByTone['Educational']", is(11.0)))
                .andExpect(jsonPath("$.avgEngagementByTone['deep-dive']", is(15.0)))
                .andExpect(jsonPath("$.recommendedPillar").isNotEmpty());
    }

    @Test
    void summaryOnEmptyTableReturnsZeroEmptyMapsAndDefaultRecommendation() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(0)))
                .andExpect(jsonPath("$.totalPosts", is(0)))
                .andExpect(jsonPath("$.lastCollectedAt").isEmpty())
                .andExpect(jsonPath("$.totals.views", is(0)))
                .andExpect(jsonPath("$.totals.reach", is(0)))
                .andExpect(jsonPath("$.totals.likes", is(0)))
                .andExpect(jsonPath("$.totals.comments", is(0)))
                .andExpect(jsonPath("$.totals.saved", is(0)))
                .andExpect(jsonPath("$.totals.shares", is(0)))
                .andExpect(jsonPath("$.totals.engagementScore", is(0.0)))
                .andExpect(jsonPath("$.averages.views", is(0.0)))
                .andExpect(jsonPath("$.pillarMetrics").isMap())
                .andExpect(jsonPath("$.pillarMetrics").isEmpty())
                .andExpect(jsonPath("$.toneMetrics").isMap())
                .andExpect(jsonPath("$.toneMetrics").isEmpty())
                .andExpect(jsonPath("$.avgEngagementByPillar").isMap())
                .andExpect(jsonPath("$.avgEngagementByPillar").isEmpty())
                .andExpect(jsonPath("$.avgEngagementByTone").isMap())
                .andExpect(jsonPath("$.avgEngagementByTone").isEmpty())
                .andExpect(jsonPath("$.recommendedPillar").isNotEmpty());

        AnalyticsService.AnalyticsSummary summary = analyticsService.getSummary();
        assertThat(summary.totalSamples()).isZero();
        assertThat(summary.totalPosts()).isZero();
        assertThat(summary.lastCollectedAt()).isNull();
        assertThat(summary.totals()).isEqualTo(AnalyticsService.MetricTotals.empty());
        assertThat(summary.averages()).isEqualTo(AnalyticsService.MetricAverages.empty());
        assertThat(summary.pillarMetrics()).isEmpty();
        assertThat(summary.toneMetrics()).isEmpty();
        assertThat(summary.avgEngagementByPillar()).isEmpty();
        assertThat(summary.avgEngagementByTone()).isEmpty();
        assertThat(DEFAULT_PILLARS).contains(summary.recommendedPillar());
    }

    private PostInsight saveSnapshot(
            UUID jobId,
            UUID accountId,
            String mediaId,
            String pillar,
            String tone,
            int views,
            int reach,
            int likes,
            int comments,
            int saved,
            int shares,
            Instant capturedAt) {
        PostInsight insight = new PostInsight();
        insight.setJobId(jobId);
        insight.setInstagramAccountId(accountId);
        insight.setInstagramMediaId(mediaId);
        insight.setPillar(pillar);
        insight.setTone(tone);
        insight.setImpressions(views);
        insight.setReach(reach);
        insight.setLikes(likes);
        insight.setComments(comments);
        insight.setSaved(saved);
        insight.setShares(shares);
        insight.setEngagementScore(
                AnalyticsService.computeEngagementScore(reach, saved, shares, likes, comments));
        PostInsight savedRow = postInsightRepository.saveAndFlush(insight);
        jdbcTemplate.update(
                "UPDATE post_insights SET captured_at = ? WHERE id = ?",
                Timestamp.from(capturedAt),
                savedRow.getId());
        return savedRow;
    }

    @Test
    void summaryDeduplicatesLatestSnapshotPerPostWhilePreservingTotalSamples() throws Exception {
        UUID jobId = UUID.randomUUID();
        UUID otherJobId = UUID.randomUUID();
        Instant t1 = Instant.parse("2027-01-01T10:00:00Z");
        Instant t2 = Instant.parse("2027-01-01T12:00:00Z");
        Instant t3 = Instant.parse("2027-01-01T11:00:00Z");

        // Older snapshot for jobId (must NOT double-count in totals/averages/pillarMetrics)
        saveSnapshot(jobId, null, "m1", "Go Bites", "educational", 100, 50, 5, 1, 2, 1, t1);
        // Newer snapshot for jobId (must WIN)
        saveSnapshot(jobId, null, "m1", "Go Bites", "educational", 240, 100, 10, 4, 3, 2, t2);
        // Distinct post
        saveSnapshot(otherJobId, null, "m2", "Rust Systems", "deep-dive", 60, 100, 4, 0, 1, 1, t3);

        mockMvc.perform(get("/api/v1/analytics/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(3)))
                .andExpect(jsonPath("$.totalPosts", is(2)))
                .andExpect(jsonPath("$.lastCollectedAt", is("2027-01-01T12:00:00Z")))
                .andExpect(jsonPath("$.totals.views", is(300)))
                .andExpect(jsonPath("$.totals.reach", is(200)))
                .andExpect(jsonPath("$.totals.likes", is(14)))
                .andExpect(jsonPath("$.totals.comments", is(4)))
                .andExpect(jsonPath("$.totals.saved", is(4)))
                .andExpect(jsonPath("$.totals.shares", is(3)))
                // Independent portfolio weighted score: (4*3 + 3*4 + 14 + 4*2) / 200 * 100 = 46/200*100 = 23.0
                .andExpect(jsonPath("$.totals.engagementScore", is(23.0)))
                .andExpect(jsonPath("$.averages.views", is(150.0)))
                .andExpect(jsonPath("$.averages.reach", is(100.0)))
                .andExpect(jsonPath("$.pillarMetrics['Go Bites'].postCount", is(1)))
                .andExpect(jsonPath("$.pillarMetrics['Go Bites'].avgViews", is(240.0)))
                .andExpect(jsonPath("$.pillarMetrics['Rust Systems'].postCount", is(1)))
                .andExpect(jsonPath("$.pillarMetrics['Rust Systems'].avgViews", is(60.0)))
                .andExpect(jsonPath("$.toneMetrics['educational'].postCount", is(1)))
                .andExpect(jsonPath("$.toneMetrics['educational'].avgLikes", is(10.0)))
                .andExpect(jsonPath("$.toneMetrics['deep-dive'].postCount", is(1)));
    }

    @Test
    void summaryKeepsOrphanManualRowsDistinctAndDeduplicatesByMediaIdFallback() {
        Instant t1 = Instant.parse("2027-01-01T08:00:00Z");
        Instant t2 = Instant.parse("2027-01-01T09:00:00Z");

        // Two manual rows with neither jobId nor instagramMediaId must remain 2 distinct posts
        saveSnapshot(null, null, null, "Go Bites", "educational", 50, 40, 2, 0, 1, 0, t1);
        saveSnapshot(null, null, "   ", "Go Bites", "educational", 70, 60, 3, 1, 0, 1, t2);
        // Two snapshots sharing instagramMediaId (jobId == null) must collapse to latest
        saveSnapshot(null, null, "media-fallback", "AI Systems", "punchy", 100, 80, 5, 1, 2, 0, t1);
        saveSnapshot(null, null, "media-fallback", "AI Systems", "punchy", 200, 120, 8, 2, 3, 1, t2);

        AnalyticsService.AnalyticsSummary summary = analyticsService.getSummary();

        assertThat(summary.totalSamples()).isEqualTo(4);
        assertThat(summary.totalPosts()).isEqualTo(3);
        assertThat(summary.totals().views()).isEqualTo(320L); // 50 + 70 + 200
        assertThat(summary.pillarMetrics().get("Go Bites").postCount()).isEqualTo(2);
        assertThat(summary.pillarMetrics().get("AI Systems").postCount()).isEqualTo(1);
        assertThat(summary.pillarMetrics().get("AI Systems").avgViews()).isEqualTo(200.0);
    }

    @Test
    void summaryScopesMetricsToAccountAndRejectsMalformedAccountUuid() throws Exception {
        UUID accountA = UUID.randomUUID();
        UUID accountB = UUID.randomUUID();
        Instant t1 = Instant.parse("2027-01-01T10:00:00Z");

        saveSnapshot(UUID.randomUUID(), accountA, "ma", "Go Bites", "educational", 400, 200, 20, 2, 5, 3, t1);
        saveSnapshot(UUID.randomUUID(), accountB, "mb", "Rust Systems", "deep-dive", 900, 500, 50, 5, 10, 8, t1);

        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("instagramAccountId", accountA.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(1)))
                .andExpect(jsonPath("$.totalPosts", is(1)))
                .andExpect(jsonPath("$.totals.views", is(400)))
                .andExpect(jsonPath("$.pillarMetrics['Go Bites'].postCount", is(1)))
                .andExpect(jsonPath("$.pillarMetrics['Rust Systems']").doesNotExist());

        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("instagramAccountId", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
    }

    @Test
    void selectLatestSnapshotsBreaksEqualTimestampTiesByLargestId() {
        UUID jobId = UUID.randomUUID();
        Instant sameTime = Instant.parse("2027-01-01T12:00:00Z");

        PostInsight first = saveSnapshot(jobId, null, "m-tie", "Go Bites", "educational", 100, 50, 1, 0, 0, 0, sameTime);
        PostInsight second = saveSnapshot(jobId, null, "m-tie", "Go Bites", "educational", 350, 100, 9, 1, 2, 1, sameTime);

        PostInsight expectedWinner =
                first.getId().toString().compareTo(second.getId().toString()) > 0 ? first : second;
        first.setCapturedAt(sameTime);
        second.setCapturedAt(sameTime);

        List<PostInsight> deduped = analyticsService.selectLatestSnapshotsPerPost(List.of(first, second));

        assertThat(deduped).hasSize(1);
        assertThat(deduped.get(0).getId()).isEqualTo(expectedWinner.getId());
        assertThat(deduped.get(0).getImpressions()).isEqualTo(expectedWinner.getImpressions());
    }

    @Test
    void postsEndpointDeduplicatesJoinsJobMetadataFiltersAndSorts() throws Exception {
        Job carouselJob = new Job("spf13/cobra", JobStatus.PUBLISHED);
        carouselJob.setMediaFormat("CAROUSEL");
        carouselJob.setPillar("Go Bites");
        carouselJob.setTone("educational");
        carouselJob.setImageUrls(List.of("https://cdn.example.com/slide1.png"));
        carouselJob.setScheduledAt(Instant.parse("2027-01-01T09:00:00Z"));
        carouselJob = jobRepository.saveAndFlush(carouselJob);

        Job reelJob = new Job("go-channels-reel", JobStatus.PUBLISHED);
        reelJob.setMediaFormat("REEL");
        reelJob.setPillar("Go Concurrency");
        reelJob.setTone("punchy");
        reelJob.setCoverUrl("https://cdn.example.com/cover.jpg");
        reelJob = jobRepository.saveAndFlush(reelJob);

        Instant t1 = Instant.parse("2027-01-01T10:00:00Z");
        Instant t2 = Instant.parse("2027-01-02T10:00:00Z");
        Instant t3 = Instant.parse("2027-01-02T12:00:00Z");

        // Older snapshot for carouselJob (must be excluded)
        saveSnapshot(carouselJob.getId(), null, "m-car", "Go Bites", "educational", 100, 80, 4, 0, 1, 0, t1);
        // Latest snapshot for carouselJob
        saveSnapshot(carouselJob.getId(), null, "m-car", "Go Bites", "educational", 500, 250, 20, 3, 5, 2, t2);
        // Reel snapshot
        saveSnapshot(reelJob.getId(), null, "m-reel", "Go Concurrency", "punchy", 900, 400, 40, 6, 8, 5, t3);

        mockMvc.perform(get("/api/v1/analytics/posts")
                        .param("sort", "views")
                        .param("dir", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()", is(2)))
                .andExpect(jsonPath("$[0].jobId", is(reelJob.getId().toString())))
                .andExpect(jsonPath("$[0].topic", is("go-channels-reel")))
                .andExpect(jsonPath("$[0].mediaFormat", is("REEL")))
                .andExpect(jsonPath("$[0].thumbnailUrl", is("https://cdn.example.com/cover.jpg")))
                .andExpect(jsonPath("$[0].views", is(900)))
                .andExpect(jsonPath("$[1].jobId", is(carouselJob.getId().toString())))
                .andExpect(jsonPath("$[1].topic", is("spf13/cobra")))
                .andExpect(jsonPath("$[1].mediaFormat", is("CAROUSEL")))
                .andExpect(jsonPath("$[1].thumbnailUrl", is("https://cdn.example.com/slide1.png")))
                .andExpect(jsonPath("$[1].publishedAt", is("2027-01-01T09:00:00Z")))
                .andExpect(jsonPath("$[1].views", is(500)));

        mockMvc.perform(get("/api/v1/analytics/posts")
                        .param("mediaFormat", "reel")
                        .param("pillar", "Go Concurrency"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()", is(1)))
                .andExpect(jsonPath("$[0].topic", is("go-channels-reel")));
    }

    @Test
    void postsEndpointKeepsOrphanedInsightsAndRejectsInvalidParameters() throws Exception {
        UUID deletedJobId = UUID.randomUUID();
        Instant t1 = Instant.parse("2027-01-01T10:00:00Z");
        Instant t2 = Instant.parse("2027-01-03T10:00:00Z");

        saveSnapshot(deletedJobId, null, "m-orphan-1", "Go Bites", "educational", 120, 90, 5, 1, 2, 0, t1);
        saveSnapshot(null, null, "m-orphan-2", "Rust Systems", "deep-dive", 80, 60, 2, 0, 1, 0, t2);

        mockMvc.perform(get("/api/v1/analytics/posts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()", is(2)))
                .andExpect(jsonPath("$[0].instagramMediaId", is("m-orphan-2")))
                .andExpect(jsonPath("$[0].jobId").isEmpty())
                .andExpect(jsonPath("$[0].topic").isEmpty())
                .andExpect(jsonPath("$[0].mediaFormat").isEmpty())
                .andExpect(jsonPath("$[1].jobId", is(deletedJobId.toString())))
                .andExpect(jsonPath("$[1].topic").isEmpty());

        mockMvc.perform(get("/api/v1/analytics/posts")
                        .param("from", "2027-01-01")
                        .param("to", "2027-01-02")
                        .param("tz", "UTC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()", is(1)))
                .andExpect(jsonPath("$[0].instagramMediaId", is("m-orphan-1")));

        // Invalid parameters -> 400 with error message
        mockMvc.perform(get("/api/v1/analytics/posts").param("sort", "bogus"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
        mockMvc.perform(get("/api/v1/analytics/posts").param("dir", "sideways"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
        mockMvc.perform(get("/api/v1/analytics/posts").param("mediaFormat", "TIKTOK"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
        mockMvc.perform(get("/api/v1/analytics/posts").param("from", "2027-01-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
        mockMvc.perform(get("/api/v1/analytics/posts")
                        .param("from", "2027-01-05")
                        .param("to", "2027-01-02"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
        mockMvc.perform(get("/api/v1/analytics/posts").param("tz", "Mars/Olympus"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
        mockMvc.perform(get("/api/v1/analytics/posts").param("instagramAccountId", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
    }

    @Test
    void summarySupportsDateWindowAndFormatMetricsWithUnknownBucket() throws Exception {
        Job carouselJob = new Job("go-carousel", JobStatus.PUBLISHED);
        carouselJob.setMediaFormat("CAROUSEL");
        carouselJob = jobRepository.saveAndFlush(carouselJob);

        Job blankFormatJob = new Job("go-legacy-blank", JobStatus.PUBLISHED);
        blankFormatJob.setMediaFormat(" ");
        blankFormatJob = jobRepository.saveAndFlush(blankFormatJob);

        Job reelJob = new Job("go-reel", JobStatus.PUBLISHED);
        reelJob.setMediaFormat("REEL");
        reelJob = jobRepository.saveAndFlush(reelJob);

        // Inside Asia/Kolkata [2027-01-01, 2027-01-03): 2026-12-31T18:30:00Z .. 2027-01-02T18:30:00Z
        saveSnapshot(carouselJob.getId(), null, "m1", "Go Bites", "educational", 200, 100, 10, 1, 2, 1,
                Instant.parse("2027-01-01T10:00:00Z"));
        // Real job with blank mediaFormat aligns with /posts -> CAROUSEL
        saveSnapshot(blankFormatJob.getId(), null, "m1b", "Go Bites", "educational", 400, 200, 20, 2, 4, 1,
                Instant.parse("2027-01-01T12:00:00Z"));
        saveSnapshot(reelJob.getId(), null, "m2", "Go Bites", "punchy", 600, 300, 30, 3, 6, 2,
                Instant.parse("2027-01-02T10:00:00Z"));
        // Orphan row (no job -> UNKNOWN)
        saveSnapshot(null, null, "m3", "Rust Systems", "deep-dive", 100, 50, 5, 0, 1, 0,
                Instant.parse("2027-01-02T12:00:00Z"));
        // Outside window (must be excluded)
        saveSnapshot(UUID.randomUUID(), null, "m4", "AI Systems", "educational", 9999, 999, 99, 9, 9, 9,
                Instant.parse("2027-01-05T10:00:00Z"));

        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("from", "2027-01-01")
                        .param("to", "2027-01-03")
                        .param("tz", "Asia/Kolkata"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSamples", is(4)))
                .andExpect(jsonPath("$.totalPosts", is(4)))
                .andExpect(jsonPath("$.totals.views", is(1300)))
                .andExpect(jsonPath("$.formatMetrics['CAROUSEL'].postCount", is(2)))
                .andExpect(jsonPath("$.formatMetrics['CAROUSEL'].avgViews", is(300.0)))
                .andExpect(jsonPath("$.formatMetrics['REEL'].postCount", is(1)))
                .andExpect(jsonPath("$.formatMetrics['REEL'].avgViews", is(600.0)))
                .andExpect(jsonPath("$.formatMetrics['UNKNOWN'].postCount", is(1)))
                .andExpect(jsonPath("$.formatMetrics['UNKNOWN'].avgViews", is(100.0)));

        mockMvc.perform(get("/api/v1/analytics/summary")
                        .param("from", "2027-01-05")
                        .param("to", "2027-01-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
    }

    @Test
    void trendsEndpointCarriesForwardLatestSnapshotPerPostWithoutDoubleCounting() throws Exception {
        UUID jobId = UUID.randomUUID();
        saveSnapshot(jobId, null, "m-trend", "Go Bites", "educational", 100, 50, 4, 1, 1, 0,
                Instant.parse("2027-01-01T08:00:00Z"));
        // Same-day newer snapshot must replace earlier 100, never add to 200
        saveSnapshot(jobId, null, "m-trend", "Go Bites", "educational", 120, 60, 5, 1, 1, 0,
                Instant.parse("2027-01-01T18:00:00Z"));
        // Day 3 snapshot updates the post from 120 -> 250
        saveSnapshot(jobId, null, "m-trend", "Go Bites", "educational", 250, 100, 10, 2, 3, 1,
                Instant.parse("2027-01-03T10:00:00Z"));

        mockMvc.perform(get("/api/v1/analytics/trends")
                        .param("from", "2027-01-01")
                        .param("to", "2027-01-04")
                        .param("tz", "UTC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()", is(3)))
                .andExpect(jsonPath("$[0].date", is("2027-01-01")))
                .andExpect(jsonPath("$[0].postCount", is(1)))
                .andExpect(jsonPath("$[0].views", is(120)))
                .andExpect(jsonPath("$[1].date", is("2027-01-02")))
                .andExpect(jsonPath("$[1].postCount", is(1)))
                .andExpect(jsonPath("$[1].views", is(120)))
                .andExpect(jsonPath("$[2].date", is("2027-01-03")))
                .andExpect(jsonPath("$[2].postCount", is(1)))
                .andExpect(jsonPath("$[2].views", is(250)));

        // Range > 366 days must fail loudly with 400
        mockMvc.perform(get("/api/v1/analytics/trends")
                        .param("from", "2025-01-01")
                        .param("to", "2027-01-01")
                        .param("tz", "UTC"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").isNotEmpty());
    }

    @Test
    void manualInsightWithJobResolvesMissingPillarAndToneFromJob() {
        Job job = new Job("metadata-source", JobStatus.PUBLISHED);
        job.setPillar("Go Bites");
        job.setTone("educational");
        job = jobRepository.saveAndFlush(job);

        PostInsight insight = new PostInsight();
        insight.setJobId(job.getId());
        insight.setReach(100);

        PostInsight saved = analyticsService.recordManualInsight(insight);

        assertThat(saved.getPillar()).isEqualTo("Go Bites");
        assertThat(saved.getTone()).isEqualTo("educational");
    }

    @Test
    void manualInsightWithoutJobMetadataIsRejected() {
        PostInsight insight = new PostInsight();
        insight.setReach(100);

        assertThat(org.assertj.core.api.Assertions.catchThrowable(
                () -> analyticsService.recordManualInsight(insight)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("pillar");
    }

    @Test
    void collectEndpointReturnsCountsWhenNoPublishedJobsExist() throws Exception {
        mockMvc.perform(post("/api/v1/analytics/collect"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.collected", is(0)))
                .andExpect(jsonPath("$.skipped", is(0)))
                .andExpect(jsonPath("$.failed", is(0)));
    }

    @Test
    void collectInsightsSkipsPublishedJobWithMissingPillar() {
        Job job = new Job("kubernetes/kubernetes", JobStatus.PUBLISHED);
        job.setInstagramMediaId("17900568927432272");
        job.setPillar("   ");
        job.setTone("educational");
        jobRepository.saveAndFlush(job);

        AnalyticsService.CollectionResult result = analyticsService.collectInsights();

        assertThat(result.collected()).isZero();
        assertThat(result.skipped()).isEqualTo(1);
        assertThat(result.failed()).isZero();
        assertThat(postInsightRepository.findAll()).isEmpty();
    }

    @Test
    void collectInsightsCapturesLikesAndCommentsCountsIntoEngagementScore() {
        Job job = new Job("anthropics/anthropic-sdk-go", JobStatus.PUBLISHED);
        job.setInstagramMediaId("18139877155786255");
        job.setPillar("Go Bites");
        job.setTone("educational");
        job = jobRepository.saveAndFlush(job);

        RestClient.Builder builder = RestClient.builder().baseUrl("https://graph.facebook.com/v25.0");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(
                        "https://graph.facebook.com/v25.0/18139877155786255/insights?metric=views,reach,saved,shares&access_token=test-token"))
                .andRespond(withSuccess("""
                        {
                          "data": [
                            {"name": "views", "values": [{"value": 240}]},
                            {"name": "reach", "values": [{"value": 100}]},
                            {"name": "saved", "values": [{"value": 3}]},
                            {"name": "shares", "values": [{"value": 2}]}
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));
        server.expect(requestTo(
                        "https://graph.facebook.com/v25.0/18139877155786255?fields=like_count,comments_count&access_token=test-token"))
                .andRespond(withSuccess("""
                        {"like_count": 10, "comments_count": 4}
                        """, MediaType.APPLICATION_JSON));

        InstagramCredentialResolver resolver = mock(InstagramCredentialResolver.class);
        when(resolver.resolveForJob(any(Job.class), eq(false)))
                .thenReturn(new InstagramCredentialResolver.ResolvedCredentials(
                        "ig-user", "test-token", null, "@golang_verse", true));

        AnalyticsService service = new AnalyticsService(
                jobRepository, postInsightRepository, resolver, builder.build(), true);

        AnalyticsService.CollectionResult result = service.collectInsights();

        server.verify();
        assertThat(result).isEqualTo(new AnalyticsService.CollectionResult(1, 0, 0));
        List<PostInsight> saved = postInsightRepository.findAll();
        assertThat(saved).hasSize(1);
        PostInsight row = saved.get(0);
        assertThat(row.getJobId()).isEqualTo(job.getId());
        assertThat(row.getPillar()).isEqualTo("Go Bites");
        assertThat(row.getTone()).isEqualTo("educational");
        assertThat(row.getImpressions()).isEqualTo(240);
        assertThat(row.getReach()).isEqualTo(100);
        assertThat(row.getSaved()).isEqualTo(3);
        assertThat(row.getShares()).isEqualTo(2);
        assertThat(row.getLikes()).isEqualTo(10);
        assertThat(row.getComments()).isEqualTo(4);
        // Independent check: (3*3 + 2*4 + 10 + 4*2) / 100 * 100 = 35.0
        assertThat(row.getEngagementScore()).isEqualTo(35.0);
    }
}
