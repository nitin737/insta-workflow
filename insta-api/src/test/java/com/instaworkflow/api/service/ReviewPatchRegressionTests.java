package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ReviewPatchRegressionTests {

    @Test
    void secretRedactorHandlesEncodedTailsEscapedJsonGeminiKeysAndWebhookPaths() {
        assertThat(SecretRedactor.redact("url?access_token%3Dabc%2Bdef%3D%3D&next=1"))
                .doesNotContain("abc").doesNotContain("def").contains("access_token%3D[REDACTED]");
        assertThat(SecretRedactor.redact("{\\\"access_token\\\":\\\"tok123456\\\"}"))
                .doesNotContain("tok123456").contains("[REDACTED]");
        assertThat(SecretRedactor.redact("Gemini key AIzaSyD123456789012345678901234567890123 failed"))
                .doesNotContain("AIzaSyD").contains("[REDACTED]");
        assertThat(SecretRedactor.redact("https://hooks.slack.com/services/T111/B222/SECRET_VALUE"))
                .doesNotContain("SECRET_VALUE").contains("[REDACTED]");
        assertThat(SecretRedactor.redact("https://api.example/x?key=my-secret&ok=true"))
                .doesNotContain("my-secret").contains("ok=true");
    }

    @Test
    void renderingServiceBlocksPrivateAndMetadataHosts() {
        assertThat(RenderingService.isBlockedRenderUrl("http://127.0.0.1:8081/internal")).isTrue();
        assertThat(RenderingService.isBlockedRenderUrl("http://169.254.169.254/latest/meta-data/")).isTrue();
        assertThat(RenderingService.isBlockedRenderUrl("http://localhost:3002/health")).isTrue();
        assertThat(RenderingService.isBlockedRenderUrl("http://10.0.0.5/secret")).isTrue();
        assertThat(RenderingService.isBlockedRenderUrl("file:///etc/passwd")).isTrue();
        assertThat(RenderingService.isBlockedRenderUrl("https://res.cloudinary.com/demo/image/upload/sample.jpg")).isFalse();
    }

    @Test
    void instagramPublisherSkipsDuplicateMediaPublishWhenContainerAlreadyPublished() {
        InstagramProperties props = new InstagramProperties();
        props.setApiUrl("https://graph.facebook.com/v25.0");
        props.setDryRun(false);
        props.getAccount().setId("17841400000000001");
        props.getAccess().setToken("EAAGm0PX4ZCps1234567890abcdef");
        props.setPollMaxAttempts(1);
        props.setPollIntervalMs(0L);

        RestClient.Builder builder = RestClient.builder().baseUrl(props.getApiUrl());
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        // Only GET /{containerId}?fields=status_code... should be called; NO POST /media_publish!
        server.expect(method(HttpMethod.GET))
                .andExpect(requestTo(org.hamcrest.Matchers.containsString("/ctr-already-live")))
                .andRespond(withSuccess("{\"status_code\":\"PUBLISHED\"}", MediaType.APPLICATION_JSON));

        InstagramPublisherService publisher = new InstagramPublisherService(props, builder.build(), null);
        Job job = new Job("demo", JobStatus.PUBLISHING);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("CAROUSEL");
        job.setImageUrls(List.of("https://cdn.example/1.png", "https://cdn.example/2.png"));
        job.setInstagramContainerId("ctr-already-live");

        publisher.publish(job);
        server.verify();
    }
}
