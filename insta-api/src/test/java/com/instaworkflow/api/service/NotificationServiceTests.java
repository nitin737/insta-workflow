package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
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
        assertThatCode(() -> blank.notifyJobReady(job)).doesNotThrowAnyException();
        assertThatCode(() -> blank.notifyJobFailed(job)).doesNotThrowAnyException();
        assertThatCode(() -> blank.notifyPublishFailed(job)).doesNotThrowAnyException();
    }

    @Test
    void notifyJobReadyFormatsAllFourMediaFormats() {
        var builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NotificationService service = new NotificationService(WEBHOOK_URL, builder.build());

        Job carousel = baseJob("CAROUSEL", JobStatus.COMPLETED, null);
        carousel.setImageUrls(List.of("https://cdn.example/1.png", "https://cdn.example/2.png"));

        Job single = baseJob("SINGLE_IMAGE", JobStatus.COMPLETED, "4:5");
        single.setImageUrls(List.of("https://cdn.example/single.jpg"));

        Job story = baseJob("STORY", JobStatus.COMPLETED, "9:16");
        story.setImageUrls(List.of("https://cdn.example/story.jpg"));

        Job reel = baseJob("REEL", JobStatus.COMPLETED, "9:16");
        reel.setVideoUrl("https://cdn.example/reel.mp4");
        reel.setCoverUrl("https://cdn.example/cover.jpg");
        reel.setDurationSeconds(18.5);
        reel.setAudioTrackId("none");

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Carousel Ready for Review")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Slides: 2")))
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
                .andExpect(content().string(org.hamcrest.Matchers.containsString("none (silent)")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("reel.mp4")))
                .andRespond(withSuccess());

        service.notifyJobReady(carousel);
        service.notifyJobReady(single);
        service.notifyJobReady(story);
        service.notifyJobReady(reel);
        server.verify();
    }

    @Test
    void failureAndAccountAlertsRedactSecretsAndIncludeContainerGuidance() {
        var builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NotificationService service = new NotificationService(WEBHOOK_URL, builder.build());

        String secret = "EAAGm0PX4ZCps1234567890abcdef";
        Job failed = baseJob("CAROUSEL", JobStatus.FAILED, null);
        failed.setErrorMessage("Gemini call failed access_token=" + secret);

        Job pubFailed = baseJob("REEL", JobStatus.PUBLISH_FAILED, "9:16");
        pubFailed.setInstagramContainerId("reel-ctr-99");
        pubFailed.setErrorMessage("Bearer " + secret + " rejected");

        InstagramAccount account = new InstagramAccount();
        account.setId(UUID.randomUUID());
        account.setHandle("@studio_main");
        account.setDisplayName("Studio Main");
        account.setTokenExpiresAt(Instant.parse("2027-01-05T00:00:00Z"));
        account.setEncryptedAccessToken("ciphertext-must-never-leak");

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"JOB_FAILED\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("[REDACTED]")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(secret))))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"PUBLISH_FAILED\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("reel-ctr-99")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("resetContainer=false")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(secret))))
                .andRespond(withSuccess());

        server.expect(requestTo(WEBHOOK_URL))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"event\":\"TOKEN_EXPIRING_SOON\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("@studio_main")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("ciphertext"))))
                .andRespond(withSuccess());

        service.notifyJobFailed(failed);
        service.notifyPublishFailed(pubFailed);
        service.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.EXPIRING_SOON);
        service.notifyAccountTokenStatus(account, InstagramAccountDerivedStatus.ACTIVE);
        server.verify();
    }

    @Test
    void webhookFailuresAreSwallowedGracefully() {
        var builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        NotificationService service = new NotificationService(WEBHOOK_URL, builder.build());

        server.expect(requestTo(WEBHOOK_URL))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR)
                        .contentType(MediaType.TEXT_PLAIN)
                        .body("downstream error"));

        Job job = baseJob("CAROUSEL", JobStatus.FAILED, null);
        assertThatCode(() -> service.notifyJobFailed(job)).doesNotThrowAnyException();
        server.verify();
    }

    @Test
    void jobRecoveryAndPublisherSchedulerNotifyOnFailure() {
        JobRepository repo = mock(JobRepository.class);
        NotificationService notifier = mock(NotificationService.class);

        Job stuckRender = baseJob("CAROUSEL", JobStatus.RENDERING, null);
        Job stuckPublish = baseJob("REEL", JobStatus.PUBLISHING, "9:16");
        stuckPublish.setInstagramContainerId("ctr-abc");

        when(repo.findByStatusIn(any())).thenReturn(List.of(stuckRender, stuckPublish));
        when(repo.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        JobRecoveryService recovery = new JobRecoveryService(repo, notifier);
        recovery.recoverInterruptedJobs();

        verify(notifier).notifyJobFailed(stuckRender);
        verify(notifier).notifyPublishFailed(stuckPublish);
        assertThat(stuckPublish.getErrorMessage()).contains("ctr-abc").contains("resetContainer=false");

        InstagramPublisherService publisher = mock(InstagramPublisherService.class);
        JobEventService events = mock(JobEventService.class);
        Job failingPublish = baseJob("SINGLE_IMAGE", JobStatus.APPROVED, "4:5");
        when(publisher.isDryRun()).thenReturn(false);
        when(repo.transitionStatus(eq(failingPublish.getId()), eq(JobStatus.APPROVED), eq(JobStatus.PUBLISHING)))
                .thenReturn(1);
        org.mockito.Mockito.doThrow(new AccountCredentialException("Expired token EAAGm0PX4ZCps1234567890abcdef"))
                .when(publisher).publish(failingPublish);

        PublisherScheduler scheduler = new PublisherScheduler(repo, publisher, events, notifier);
        scheduler.publishJob(failingPublish);

        verify(notifier).notifyPublishFailed(failingPublish);
        assertThat(failingPublish.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(failingPublish.getErrorMessage()).contains("[REDACTED]");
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
