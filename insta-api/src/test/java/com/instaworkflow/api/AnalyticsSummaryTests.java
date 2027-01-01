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
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;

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
                .andExpect(jsonPath("$.avgEngagementByPillar").isMap())
                .andExpect(jsonPath("$.avgEngagementByPillar").isEmpty())
                .andExpect(jsonPath("$.avgEngagementByTone").isMap())
                .andExpect(jsonPath("$.avgEngagementByTone").isEmpty())
                .andExpect(jsonPath("$.recommendedPillar").isNotEmpty());

        AnalyticsService.AnalyticsSummary summary = analyticsService.getSummary();
        assertThat(summary.totalSamples()).isZero();
        assertThat(summary.avgEngagementByPillar()).isEmpty();
        assertThat(summary.avgEngagementByTone()).isEmpty();
        assertThat(DEFAULT_PILLARS).contains(summary.recommendedPillar());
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
