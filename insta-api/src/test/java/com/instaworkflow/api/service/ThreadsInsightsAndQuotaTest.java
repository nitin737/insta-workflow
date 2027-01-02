package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ThreadsInsightsAndQuotaTest {

    @Test
    void collectInsightsIngestsThreadsMetricsAndIsolatesAccountFailures() {
        JobRepository jobRepo = mock(JobRepository.class);
        PostInsightRepository insightRepo = mock(PostInsightRepository.class);
        InstagramCredentialResolver igResolver = mock(InstagramCredentialResolver.class);
        ThreadsCredentialResolver thResolver = mock(ThreadsCredentialResolver.class);

        UUID accOk = UUID.randomUUID();
        UUID accBad = UUID.randomUUID();

        Job okJob = new Job("Go concurrency", JobStatus.PUBLISHED);
        okJob.setId(UUID.randomUUID());
        okJob.setPillar("Go Bites");
        okJob.setTone("punchy");
        okJob.setThreadsAccountId(accOk);
        okJob.setThreadsStatus(ThreadsPublishStatus.PUBLISHED);
        okJob.setThreadsMediaId("th-media-1");

        Job badJob = new Job("Broken token job", JobStatus.PUBLISHED);
        badJob.setId(UUID.randomUUID());
        badJob.setPillar("Go Bites");
        badJob.setTone("punchy");
        badJob.setThreadsAccountId(accBad);
        badJob.setThreadsStatus(ThreadsPublishStatus.PUBLISHED);
        badJob.setThreadsMediaId("th-media-2");

        when(jobRepo.findByStatus(JobStatus.PUBLISHED)).thenReturn(List.of());
        when(jobRepo.findByThreadsStatus(ThreadsPublishStatus.PUBLISHED)).thenReturn(List.of(badJob, okJob));
        when(jobRepo.findById(okJob.getId())).thenReturn(Optional.of(okJob));

        when(thResolver.resolveForJob(eq(badJob), eq(false)))
                .thenThrow(new AccountCredentialException("Threads account @bad token expired"));
        when(thResolver.resolveForJob(eq(okJob), eq(false)))
                .thenReturn(new ThreadsCredentialResolver.ResolvedCredentials(
                        "th-user-1", "secret-th-token", accOk, "@ok", false));

        List<PostInsight> saved = new ArrayList<>();
        when(insightRepo.save(any(PostInsight.class))).thenAnswer(inv -> {
            PostInsight p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            p.setCapturedAt(Instant.now());
            saved.add(p);
            return p;
        });

        RestClient.Builder builder = RestClient.builder().baseUrl("https://graph.threads.net/v1.0");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/th-media-1/insights")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("""
                        {
                          "data": [
                            {"name":"views","values":[{"value":1200}]},
                            {"name":"likes","values":[{"value":50}]},
                            {"name":"replies","total_value":{"value":8}},
                            {"name":"reposts","values":[{"value":10}]},
                            {"name":"quotes","values":[{"value":2}]},
                            {"name":"shares","values":[{"value":3}]}
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));

        AnalyticsService service = new AnalyticsService(
                jobRepo,
                insightRepo,
                igResolver,
                RestClient.builder().baseUrl("https://graph.facebook.com/v22.0").build(),
                thResolver,
                builder.build(),
                false);

        AnalyticsService.CollectionResult result = service.collectInsights();

        assertThat(result.collected()).isEqualTo(1);
        assertThat(result.failed()).isEqualTo(1);
        assertThat(saved).hasSize(1);
        PostInsight row = saved.get(0);
        assertThat(row.getPlatform()).isEqualTo("THREADS");
        assertThat(row.getThreadsAccountId()).isEqualTo(accOk);
        assertThat(row.getThreadsMediaId()).isEqualTo("th-media-1");
        assertThat(row.getImpressions()).isEqualTo(1200);
        assertThat(row.getReach()).isEqualTo(1200);
        assertThat(row.getLikes()).isEqualTo(50);
        assertThat(row.getComments()).isEqualTo(8);
        assertThat(row.getShares()).isEqualTo(15);
        assertThat(row.getEngagementScore()).isGreaterThan(0.0);

        server.verify();
    }

    @Test
    void selectLatestSnapshotsKeepsInstagramAndThreadsDistinctForCrossPostedJob() {
        JobRepository jobRepo = mock(JobRepository.class);
        PostInsightRepository insightRepo = mock(PostInsightRepository.class);
        AnalyticsService service = new AnalyticsService(
                jobRepo, insightRepo, mock(InstagramCredentialResolver.class),
                RestClient.builder().build(), false);

        UUID sharedJobId = UUID.randomUUID();
        PostInsight ig = new PostInsight();
        ig.setId(UUID.randomUUID());
        ig.setJobId(sharedJobId);
        ig.setPlatform("INSTAGRAM");
        ig.setPillar("Go Bites");
        ig.setImpressions(500);
        ig.setCapturedAt(Instant.parse("2027-01-01T10:00:00Z"));

        PostInsight th = new PostInsight();
        th.setId(UUID.randomUUID());
        th.setJobId(sharedJobId);
        th.setPlatform("THREADS");
        th.setPillar("Go Bites");
        th.setImpressions(900);
        th.setCapturedAt(Instant.parse("2027-01-01T11:00:00Z"));

        List<PostInsight> latest = service.selectLatestSnapshotsPerPost(List.of(ig, th));
        assertThat(latest).hasSize(2);
    }

    @Test
    void publishingLimitParsesQuotaHandles404AndRedactsUpstream500() {
        ThreadsAccountRepository accountRepo = mock(ThreadsAccountRepository.class);
        ThreadsCredentialResolver resolver = mock(ThreadsCredentialResolver.class);

        UUID missingId = UUID.randomUUID();
        when(accountRepo.findByIdAndTenantId(missingId, 1L)).thenReturn(Optional.empty());

        UUID accountId = UUID.randomUUID();
        ThreadsAccount account = new ThreadsAccount();
        account.setId(accountId);
        account.setTenantId(1L);
        account.setThreadsUserId("th-user-42");
        account.setHandle("@quota_test");
        account.setStatus(InstagramAccountStoredStatus.ACTIVE);
        when(accountRepo.findByIdAndTenantId(accountId, 1L)).thenReturn(Optional.of(account));
        when(resolver.resolveForJob(any(Job.class), eq(false)))
                .thenReturn(new ThreadsCredentialResolver.ResolvedCredentials(
                        "th-user-42", "super-secret-token-xyz", accountId, "@quota_test", false));

        RestClient.Builder builder = RestClient.builder().baseUrl("https://graph.threads.net/v1.0");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(containsString("/th-user-42/threads_publishing_limit")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("""
                        {
                          "data": [
                            {
                              "quota_usage": 17,
                              "config": {
                                "quota_total": 250,
                                "quota_duration": 86400
                              }
                            }
                          ]
                        }
                        """, MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/th-user-42/threads_publishing_limit")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"upstream failed with access_token=super-secret-token-xyz\"}"));

        ThreadsPublishingLimitService service =
                new ThreadsPublishingLimitService(accountRepo, resolver, builder.build());

        assertThatThrownBy(() -> service.getPublishingLimit(missingId))
                .isInstanceOf(ThreadsAccountService.NotFoundException.class);

        ThreadsPublishingLimitService.PublishingLimitResponse ok = service.getPublishingLimit(accountId);
        assertThat(ok.quotaUsage()).isEqualTo(17);
        assertThat(ok.quotaTotal()).isEqualTo(250);
        assertThat(ok.durationSeconds()).isEqualTo(86400);

        assertThatThrownBy(() -> service.getPublishingLimit(accountId))
                .isInstanceOf(ThreadsPublishingLimitService.UpstreamThreadsException.class)
                .hasMessageNotContaining("super-secret-token-xyz");

        server.verify();
    }
}
