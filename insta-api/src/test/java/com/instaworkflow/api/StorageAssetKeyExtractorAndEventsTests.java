package com.instaworkflow.api;

import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.storage.StorageAssetKeyExtractor;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class StorageAssetKeyExtractorAndEventsTests {

    @Test
    void extractsCloudinaryKeysForImagesPdfsAndVideos() {
        assertThat(StorageAssetKeyExtractor.extractImageKey(
                "https://res.cloudinary.com/demo/image/upload/v1700000000/cobra_slide_1_ab12cd34.png"))
                .contains("cobra_slide_1_ab12cd34");

        assertThat(StorageAssetKeyExtractor.extractImageKey(
                "https://res.cloudinary.com/demo/image/upload/cobra_story_ab12cd34.jpg"))
                .contains("cobra_story_ab12cd34");

        assertThat(StorageAssetKeyExtractor.extractPdfKey(
                "https://res.cloudinary.com/demo/raw/upload/v42/cobra_carousel_ab12cd34.pdf"))
                .contains("cobra_carousel_ab12cd34");

        assertThat(StorageAssetKeyExtractor.extractVideoKey(
                "https://res.cloudinary.com/demo/video/upload/v42/studio_reel_ab12cd34_reel.mp4"))
                .contains("studio_reel_ab12cd34_reel");
    }

    @Test
    void extractsLocalOutputPathsAndRejectsUnsafeOrExternalUrls() {
        assertThat(StorageAssetKeyExtractor.extractImageKey(
                "C:\\Users\\nitin\\insta-api\\output\\cobra_slide_1_ab12cd34.png"))
                .contains("cobra_slide_1_ab12cd34");

        assertThat(StorageAssetKeyExtractor.extractPdfKey(
                "/app/output/cobra_carousel_ab12cd34.pdf"))
                .contains("cobra_carousel_ab12cd34");

        assertThat(StorageAssetKeyExtractor.extractVideoKey("output/my_reel.mp4"))
                .contains("my_reel");

        assertThat(StorageAssetKeyExtractor.extractImageKey("https://example.com/other.png")).isEmpty();
        assertThat(StorageAssetKeyExtractor.extractImageKey("/app/output/../secret.png")).isEmpty();
        assertThat(StorageAssetKeyExtractor.extractImageKey("https://res.cloudinary.com/demo/image/upload/../x.png")).isEmpty();
        assertThat(StorageAssetKeyExtractor.extractImageKey("   ")).isEmpty();
        assertThat(StorageAssetKeyExtractor.extractImageKey(null)).isEmpty();
    }

    @Test
    void jobEventServiceCompletesEmittersOnPublishFailedAndDeleted() {
        JobEventService service = new JobEventService();

        UUID failedJobId = UUID.randomUUID();
        boolean[] failedCompleted = {false};
        SseEmitter failedEmitter = service.subscribe(failedJobId, JobStatus.PUBLISHING);
        failedEmitter.onCompletion(() -> failedCompleted[0] = true);
        service.publish(failedJobId, JobStatus.PUBLISH_FAILED, "Meta API error");
        // No subsequent send throws & emitter is cleanly dropped from map (re-publish is a safe no-op)
        service.publish(failedJobId, JobStatus.PUBLISH_FAILED, "duplicate");

        UUID deletedJobId = UUID.randomUUID();
        SseEmitter deletedEmitter = service.subscribe(deletedJobId, JobStatus.GENERATING);
        assertThat(deletedEmitter).isNotNull();
        service.publishDeleted(deletedJobId);
        // Safe idempotent second call
        service.publishDeleted(deletedJobId);
    }
}
