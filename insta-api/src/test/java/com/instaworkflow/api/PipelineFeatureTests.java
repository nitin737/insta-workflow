package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.PostInsight;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.AnalyticsService;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.JobRecoveryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class PipelineFeatureTests {

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private CodeValidationService codeValidationService;

    @Autowired
    private AnalyticsService analyticsService;

    @Autowired
    private JobRecoveryService jobRecoveryService;

    @Test
    void formatStarsFormatsThousandsCleanly() {
        assertThat(GitHubMetadataService.formatStars(39400)).isEqualTo("39k");
        assertThat(GitHubMetadataService.formatStars(1500)).isEqualTo("1.5k");
        assertThat(GitHubMetadataService.formatStars(850)).isEqualTo("850");
    }

    @Test
    void applyToSlide1OverridesWithVerifiedStatsAndAvatars() {
        var stats = new GitHubMetadataService.GitHubRepoStats(
                "spf13", "cobra", "39k", 2900, 580,
                "Apache-2.0", "v1.8.1", "CLI library", "Go", 98.7, 1.3,
                List.of("go", "cli"),
                List.of("https://avatars.githubusercontent.com/u/173412?v=4"),
                "# Cobra\nA Commander for Go CLI");

        var slide1 = CarouselData.Slide1.builder()
                .owner("wrong")
                .repo("wrong")
                .stars("1k")
                .forks(10)
                .watchers(10)
                .license("MIT")
                .latestRelease("v0.1")
                .langGoPct(50.0)
                .langOtherPct(50.0)
                .build();

        var updated = stats.applyToSlide1(slide1);
        assertThat(updated.owner()).isEqualTo("spf13");
        assertThat(updated.repo()).isEqualTo("cobra");
        assertThat(updated.stars()).isEqualTo("39k");
        assertThat(updated.forks()).isEqualTo(2900);
        assertThat(updated.latestRelease()).isEqualTo("v1.8.1");
        assertThat(updated.langGoPct()).isEqualTo(98.7);
        assertThat(updated.contributorAvatars()).containsExactly("https://avatars.githubusercontent.com/u/173412?v=4");
        assertThat(stats.toPromptContext()).contains("README Excerpt");
    }

    @Test
    void findReadyToPublishRespectsApprovedStatusAndSchedule() {
        Job dueJob = new Job("due-topic", JobStatus.APPROVED);
        dueJob.setScheduledAt(Instant.now().minus(5, ChronoUnit.MINUTES));
        jobRepository.save(dueJob);

        Job futureJob = new Job("future-topic", JobStatus.APPROVED);
        futureJob.setScheduledAt(Instant.now().plus(2, ChronoUnit.HOURS));
        jobRepository.save(futureJob);

        Job unapprovedJob = new Job("completed-topic", JobStatus.COMPLETED);
        jobRepository.save(unapprovedJob);

        List<Job> ready = jobRepository.findReadyToPublish(JobStatus.APPROVED, Instant.now());
        assertThat(ready).extracting(Job::getTopic).contains("due-topic");
        assertThat(ready).extracting(Job::getTopic).doesNotContain("future-topic", "completed-topic");
    }

    @Test
    void codeValidationStripsFencesAndDetectsImbalance() {
        assertThat(CodeValidationService.stripMarkdownFences("```go\npackage main\n```"))
                .isEqualTo("package main");
        assertThat(CodeValidationService.hasBalancedDelimiters("func main() { fmt.Println(\"hi {\") }")).isTrue();
        assertThat(CodeValidationService.hasBalancedDelimiters("func main() {")).isFalse();

        var data = CarouselData.builder()
                .topic("test")
                .slide3(new CarouselData.Slide3("h", "```go\nfunc a() {}\n```", "func b() {", "t", null))
                .build();
        var res = codeValidationService.sanitizeAndValidate(data, "Rust");
        assertThat(res.data().slide3().beforeCode()).isEqualTo("func a() {}");
        assertThat(res.warnings()).anyMatch(w -> w.contains("slide3.afterCode"));
    }

    @Test
    void analyticsComputesEngagementAndRecordsInsights() {
        PostInsight insight = new PostInsight();
        insight.setPillar("Go Bites");
        insight.setReach(1000);
        insight.setSaved(50);
        insight.setShares(20);
        insight.setLikes(100);
        insight.setComments(10);

        PostInsight saved = analyticsService.recordManualInsight(insight);
        assertThat(saved.getEngagementScore()).isGreaterThan(0.0);
        assertThat(analyticsService.getSummary().totalSamples()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void jobRecoveryMarksInFlightJobsAsFailed() {
        Job stuckRender = new Job("stuck-repo", JobStatus.RENDERING);
        stuckRender = jobRepository.save(stuckRender);

        Job stuckPublishNoContainer = new Job("stuck-publish-no-ctr", JobStatus.PUBLISHING);
        stuckPublishNoContainer = jobRepository.save(stuckPublishNoContainer);

        Job stuckPublishWithContainer = new Job("stuck-publish-ctr", JobStatus.PUBLISHING);
        stuckPublishWithContainer.setInstagramContainerId("ctr-12345");
        stuckPublishWithContainer = jobRepository.save(stuckPublishWithContainer);

        jobRecoveryService.recoverInterruptedJobs();

        Job reloadedRender = jobRepository.findById(stuckRender.getId()).orElseThrow();
        assertThat(reloadedRender.getStatus()).isEqualTo(JobStatus.FAILED);
        assertThat(reloadedRender.getErrorMessage()).isEqualTo("Interrupted by server restart while in RENDERING");

        Job reloadedPublishNoCtr = jobRepository.findById(stuckPublishNoContainer.getId()).orElseThrow();
        assertThat(reloadedPublishNoCtr.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(reloadedPublishNoCtr.getErrorMessage())
                .contains("Interrupted by server restart while in PUBLISHING")
                .contains("before a Meta container ID was persisted")
                .contains("/retry");

        Job reloadedPublishWithCtr = jobRepository.findById(stuckPublishWithContainer.getId()).orElseThrow();
        assertThat(reloadedPublishWithCtr.getStatus()).isEqualTo(JobStatus.PUBLISH_FAILED);
        assertThat(reloadedPublishWithCtr.getInstagramContainerId()).isEqualTo("ctr-12345");
        assertThat(reloadedPublishWithCtr.getErrorMessage())
                .contains("instagramContainerId=ctr-12345")
                .contains("keep resetContainer=false");
    }

    @Test
    void instagramPublisherInstantiatesCleanly() {
        var props = new InstagramProperties();
        var publisher = new InstagramPublisherService(props);
        assertThat(publisher).isNotNull();
    }
}
