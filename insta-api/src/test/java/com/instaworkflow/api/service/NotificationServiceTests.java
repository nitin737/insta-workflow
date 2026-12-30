package com.instaworkflow.api.service;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class NotificationServiceTests {

    private static final String WEBHOOK_URL = "https://hooks.example.test/insta";

    @Test
    void blankWebhookUrlIsNoOp() {
        NotificationService blank = new NotificationService("  ");
        assertThat(blank.isConfigured()).isFalse();

        Job job = new Job("demo", JobStatus.COMPLETED);
        job.setId(UUID.randomUUID());
        InstagramAccount account = new InstagramAccount();
        account.setId(UUID.randomUUID());
        assertThatCode(() -> blank.notifyJobReady(job)).doesNotThrowAnyException();
        assertThatCode(() -> blank.notifyJobFailed(job)).doesNotThrowAnyException();
        assertThatCode(() -> blank.notifyPublishFailed(job)).doesNotThrowAnyException();
        assertThat(blank.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.EXPIRED)).isFalse();
    }

    @Test
    void notifyJobReadyFormatsAllFourMediaFormatsAndDefaultsSingleImageTo4x5() {
        var builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NotificationService service = new NotificationService(WEBHOOK_URL, builder.build());

        Job carousel = baseJob("CAROUSEL", JobStatus.COMPLETED, null);
        carousel.setImageUrls(List.of("https://cdn.example/1.png", "https://cdn.example/2.png"));

        Job single = baseJob("SINGLE_IMAGE", JobStatus.COMPLETED, null);
        single.setImageUrls(List.of("https://cdn.example/single.jpg"));

        Job story = baseJob("STORY", JobStatus.COMPLETED, "9:16");
        story.setImageUrls(List.of("https://cdn.example/story.jpg"));

        Job reel = baseJob("REEL", JobStatus.COMPLETED, "9:16");
        reel.setVideoUrl("https://cdn.example/reel.mp4");
        reel.setCoverUrl("https://cdn.example/cover.jpg");
        reel.setDurationSeconds(18.5);
        reel.setAudioTrackId("ambient-01");

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Carousel Ready for Review")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Slides: 2")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"mediaFormat\":\"CAROUSEL\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"JOB_READY\"")))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Single Image Ready for Review")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Aspect: 4:5")))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Story Ready for Review")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Aspect: 9:16")))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Reel Ready for Review")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Duration: 18.5s")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("ambient-01")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("reel.mp4")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("cover.jpg")))
                .andRespond(withSuccess());

        service.notifyJobReady(carousel);
        service.notifyJobReady(single);
        service.notifyJobReady(story);
        service.notifyJobReady(reel);
        server.verify();
    }

    @Test
    void failureAndAccountAlertsRedactSecretsAndIncludeGuidance() {
        var builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NotificationService service = new NotificationService(WEBHOOK_URL, builder.build());

        String secret = "EAAGm0PX4ZCps1234567890abcdef";
        Job failed = baseJob("CAROUSEL", JobStatus.FAILED, null);
        failed.setTopic("Ping @everyone `bad`");
        failed.setImageUrls(List.of("https://cdn.example/1.png?access_token=" + secret));
        failed.setErrorMessage("Gemini call failed access_token=" + secret);

        Job pubFailedWithCtr = baseJob("REEL", JobStatus.PUBLISH_FAILED, "9:16");
        pubFailedWithCtr.setInstagramContainerId("reel-ctr-99");
        pubFailedWithCtr.setErrorMessage("Bearer " + secret + " rejected");

        Job pubFailedNoCtr = baseJob("SINGLE_IMAGE", JobStatus.PUBLISH_FAILED, "4:5");
        pubFailedNoCtr.setErrorMessage("network timeout");

        Job pubFailedWithMediaId = baseJob("CAROUSEL", JobStatus.PUBLISH_FAILED, null);
        pubFailedWithMediaId.setInstagramMediaId("media-live-777");
        pubFailedWithMediaId.setErrorMessage("DB save failed");

        InstagramAccount account = new InstagramAccount();
        account.setId(UUID.randomUUID());
        account.setHandle("@studio_main");
        account.setDisplayName("Studio Main");
        account.setTokenExpiresAt(Instant.parse("2027-01-05T00:00:00Z"));
        account.setEncryptedAccessToken("ciphertext-must-never-leak");

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"JOB_FAILED\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("[REDACTED]")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("@everyone"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(secret))))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"PUBLISH_FAILED\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("reel-ctr-99")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("resetContainer=false")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("/publish-now")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(secret))))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"PUBLISH_FAILED\"")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("resetContainer=false"))))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"instagramMediaId\":\"media-live-777\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Reconcile this job as PUBLISHED")))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"TOKEN_EXPIRING_SOON\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("@studio_main")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("ciphertext"))))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"TOKEN_EXPIRED\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Instagram Token EXPIRED")))
                .andRespond(withSuccess());

        service.notifyJobFailed(failed);
        service.notifyPublishFailed(pubFailedWithCtr);
        service.notifyPublishFailed(pubFailedNoCtr);
        service.notifyPublishFailed(pubFailedWithMediaId);
        assertThat(service.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.EXPIRING_SOON)).isTrue();
        assertThat(service.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.EXPIRED)).isTrue();
        assertThat(service.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.ACTIVE)).isFalse();
        server.verify();
    }

    @Test
    void webhookFailuresReturnFalseAndRedactWebhookUrlSecretsFromLogs() {
        String secretWebhook = "https://hooks.slack.com/services/T000/B000/SUPER_SECRET_PATH?token=abc%3D123";
        var builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NotificationService service = new NotificationService(secretWebhook, builder.build());

        server.expect(requestTo(URI.create(secretWebhook)))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR)
                        .contentType(MediaType.TEXT_PLAIN)
                        .body("downstream error for " + secretWebhook));

        Logger logger = (Logger) LoggerFactory.getLogger(NotificationService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            InstagramAccount account = new InstagramAccount();
            account.setId(UUID.randomUUID());
            account.setHandle("@ops");
            assertThat(service.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.EXPIRED)).isFalse();
            assertThat(appender.list).isNotEmpty();
            String logged = appender.list.get(0).getFormattedMessage();
            assertThat(logged).doesNotContain("SUPER_SECRET_PATH").doesNotContain("abc%3D123");
        } finally {
            logger.detachAppender(appender);
        }
        server.verify();
    }

    @Test
    void jobRecoveryHandlesMediaIdAndAtomicSkipAndPublisherSchedulerCapturesSseRedaction() {
        JobRepository repo = mock(JobRepository.class);
        NotificationService notifier = mock(NotificationService.class);

        Job stuckRender = baseJob("CAROUSEL", JobStatus.RENDERING, null);
        Job stuckPublish = baseJob("REEL", JobStatus.PUBLISHING, "9:16");
        stuckPublish.setInstagramContainerId("ctr-abc");
        Job alreadyPublished = baseJob("CAROUSEL", JobStatus.PUBLISHING, null);
        alreadyPublished.setInstagramMediaId("media-done-123");
        Job racedJob = baseJob("CAROUSEL", JobStatus.RENDERING, null);

        when(repo.findByStatusIn(any())).thenReturn(List.of(stuckRender, stuckPublish, alreadyPublished, racedJob));
        when(repo.recoverStatus(eq(stuckRender.getId()), eq(JobStatus.RENDERING), eq(JobStatus.FAILED), any())).thenReturn(1);
        when(repo.recoverStatus(eq(stuckPublish.getId()), eq(JobStatus.PUBLISHING), eq(JobStatus.PUBLISH_FAILED), any())).thenReturn(1);
        when(repo.recoverStatus(eq(alreadyPublished.getId()), eq(JobStatus.PUBLISHING), eq(JobStatus.PUBLISHED), eq(null))).thenReturn(1);
        when(repo.recoverStatus(eq(racedJob.getId()), eq(JobStatus.RENDERING), eq(JobStatus.FAILED), any())).thenReturn(0);

        JobRecoveryService recovery = new JobRecoveryService(repo, notifier);
        recovery.recoverInterruptedJobs();

        verify(notifier, timeout(2000)).notifyJobFailed(stuckRender);
        verify(notifier, timeout(2000)).notifyPublishFailed(stuckPublish);
        verify(notifier, never()).notifyPublishFailed(alreadyPublished);
        verify(notifier, never()).notifyJobFailed(racedJob);
        assertThat(alreadyPublished.getStatus()).isEqualTo(JobStatus.PUBLISHED);
        assertThat(stuckPublish.getErrorMessage()).contains("ctr-abc").contains("resetContainer=false");

        String secret = "EAAGm0PX4ZCps1234567890abcdef";
        InstagramPublisherService publisher = mock(InstagramPublisherService.class);
        List<String> capturedSse = new ArrayList<>();
        JobEventService events = new JobEventService() {
            @Override
            public void publish(UUID jobId, JobStatus status, String message) {
                capturedSse.add(status.name() + ":" + message);
                super.publish(jobId, status, message);
            }
        };

        Job failingPublish = baseJob("SINGLE_IMAGE", JobStatus.APPROVED, "4:5");
        when(publisher.isDryRun()).thenReturn(false);
        when(repo.transitionStatus(eq(failingPublish.getId()), eq(JobStatus.APPROVED), eq(JobStatus.PUBLISHING)))
                .thenReturn(1);
        org.mockito.Mockito.doThrow(new AccountCredentialException("Expired token " + secret))
                .when(publisher).publish(failingPublish);

        PublisherScheduler scheduler = new PublisherScheduler(repo, publisher, events, notifier);
        scheduler.publishJob(failingPublish);

        verify(notifier).notifyPublishFailed(failingPublish);
        assertThat(failingPublish.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(failingPublish.getErrorMessage()).contains("[REDACTED]").doesNotContain(secret);
        assertThat(capturedSse).anySatisfy(s -> assertThat(s).contains("PUBLISH_FAILED:").contains("[REDACTED]").doesNotContain(secret));

        // Already-claimed conflict MUST rethrow without calling notifyPublishFailed
        NotificationService conflictNotifier = mock(NotificationService.class);
        PublisherScheduler conflictScheduler = new PublisherScheduler(repo, publisher, events, conflictNotifier);
        Job conflictJob = baseJob("CAROUSEL", JobStatus.APPROVED, null);
        when(repo.transitionStatus(eq(conflictJob.getId()), eq(JobStatus.APPROVED), eq(JobStatus.PUBLISHING)))
                .thenReturn(0);
        assertThatThrownBy(() -> conflictScheduler.publishJob(conflictJob, true))
                .isInstanceOf(IllegalStateException.class);
        verify(conflictNotifier, never()).notifyPublishFailed(any());

        // Generic RuntimeException emits notifyPublishFailed with redacted error
        NotificationService runtimeNotifier = mock(NotificationService.class);
        PublisherScheduler runtimeScheduler = new PublisherScheduler(repo, publisher, events, runtimeNotifier);
        Job runtimeJob = baseJob("CAROUSEL", JobStatus.APPROVED, null);
        when(repo.transitionStatus(eq(runtimeJob.getId()), eq(JobStatus.APPROVED), eq(JobStatus.PUBLISHING)))
                .thenReturn(1);
        org.mockito.Mockito.doThrow(new RuntimeException("boom access_token=" + secret))
                .when(publisher).publish(runtimeJob);
        runtimeScheduler.publishJob(runtimeJob);
        verify(runtimeNotifier).notifyPublishFailed(runtimeJob);
        assertThat(runtimeJob.getErrorMessage()).contains("[REDACTED]").doesNotContain(secret);

        // Dry-run validation error MUST keep APPROVED and NOT emit notifyPublishFailed
        NotificationService dryRunNotifier = mock(NotificationService.class);
        InstagramPublisherService dryRunPublisher = mock(InstagramPublisherService.class);
        when(dryRunPublisher.isDryRun()).thenReturn(true);
        Job dryRunJob = baseJob("SINGLE_IMAGE", JobStatus.APPROVED, "4:5");
        org.mockito.Mockito.doThrow(new IllegalArgumentException("image URL must be HTTPS"))
                .when(dryRunPublisher).publish(dryRunJob);
        PublisherScheduler dryRunScheduler = new PublisherScheduler(repo, dryRunPublisher, events, dryRunNotifier);
        dryRunScheduler.publishJob(dryRunJob);
        assertThat(dryRunJob.getStatus()).isEqualTo(JobStatus.APPROVED);
        verify(dryRunNotifier, never()).notifyPublishFailed(any());
    }

    @Test
    void rejectsInsecureHttpAndUserinfoAndAllowsHttpOnlyWhenOptedIn() {
        assertThat(new NotificationService("http://hooks.example.test/insta", false, null).isConfigured()).isFalse();
        assertThat(new NotificationService("file:///etc/passwd", true, null).isConfigured()).isFalse();
        assertThat(new NotificationService("https://user:pass@hooks.example.test/insta", false, null).isConfigured()).isFalse();
        assertThat(new NotificationService("http://host.docker.internal:18999/webhook", true, null).isConfigured()).isTrue();
    }

    private static Job baseJob(String format, JobStatus status, String aspectRatio) {
        Job job = new Job("test-topic", status);
        job.setId(UUID.randomUUID());
        job.setMediaFormat(format);
        job.setAspectRatio(aspectRatio);
        job.setPillar("Go Bites");
        job.setQaScore(92);
        return job;
    }
}
