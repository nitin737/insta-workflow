package com.instaworkflow.api;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramPublisherService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class GenerationCalendarRangeTests {

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        jobRepository.deleteAll();

        InstagramProperties instagramProperties = new InstagramProperties();
        instagramProperties.setDryRun(true);

        JobEventService jobEventService = mock(JobEventService.class);
        PublisherScheduler scheduler = new PublisherScheduler(
                jobRepository, mock(InstagramPublisherService.class), jobEventService);

        GenerationService generationService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                mock(StorageService.class),
                jobRepository,
                mock(GitHubMetadataService.class),
                jobEventService,
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                scheduler);

        GenerationController controller = new GenerationController(
                generationService, jobEventService, instagramProperties);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    private Job saveJobWithTimestamps(
            String topic,
            JobStatus status,
            Instant scheduledAt,
            Instant createdAt) {
        Job job = new Job(topic, status);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setScheduledAt(scheduledAt);
        Job saved = jobRepository.saveAndFlush(job);
        jdbcTemplate.update(
                "UPDATE jobs SET created_at = ? WHERE id = ?",
                Timestamp.from(createdAt),
                saved.getId());
        return saved;
    }

    @Test
    void defaultListReturnsTop20OrderedByCreatedAtDescAndIncludesCreatedAtField() throws Exception {
        Instant base = Instant.parse("2026-12-01T08:00:00Z");
        for (int i = 1; i <= 25; i++) {
            saveJobWithTimestamps("job-" + i, JobStatus.COMPLETED, null, base.plus(i, ChronoUnit.HOURS));
        }

        mockMvc.perform(get("/api/v1/carousels"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(20)))
                .andExpect(jsonPath("$[0].topic").value("job-25"))
                .andExpect(jsonPath("$[19].topic").value("job-6"))
                .andExpect(jsonPath("$[0].createdAt").exists())
                .andExpect(jsonPath("$[0].dryRun").value(true));
    }

    @Test
    void rangeQueryMatchesScheduledInRangeOrUnscheduledCreatedInRange() throws Exception {
        saveJobWithTimestamps(
                "scheduled-in-dec-created-nov",
                JobStatus.APPROVED,
                Instant.parse("2026-12-15T10:00:00Z"),
                Instant.parse("2026-11-20T09:00:00Z"));

        saveJobWithTimestamps(
                "unscheduled-created-in-dec",
                JobStatus.COMPLETED,
                null,
                Instant.parse("2026-12-10T12:00:00Z"));

        saveJobWithTimestamps(
                "scheduled-at-exact-from",
                JobStatus.PUBLISHED,
                Instant.parse("2026-12-01T00:00:00Z"),
                Instant.parse("2026-11-01T00:00:00Z"));

        // Exclusive `to` boundary — must NOT match
        saveJobWithTimestamps(
                "scheduled-at-exact-to",
                JobStatus.APPROVED,
                Instant.parse("2027-01-01T00:00:00Z"),
                Instant.parse("2026-12-20T00:00:00Z"));

        // Created in Dec, but scheduled in Jan — must NOT match Dec range
        saveJobWithTimestamps(
                "scheduled-in-jan-created-dec",
                JobStatus.APPROVED,
                Instant.parse("2027-01-05T09:00:00Z"),
                Instant.parse("2026-12-12T09:00:00Z"));

        // Unscheduled created in Nov — must NOT match Dec range
        saveJobWithTimestamps(
                "unscheduled-created-in-nov",
                JobStatus.COMPLETED,
                null,
                Instant.parse("2026-11-29T23:59:00Z"));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-01")
                        .param("to", "2027-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[*].topic", containsInAnyOrder(
                        "scheduled-in-dec-created-nov",
                        "unscheduled-created-in-dec",
                        "scheduled-at-exact-from")));
    }

    @Test
    void rangeQuerySupportsIsoDatetimeBoundsAndLiftsTop20Cap() throws Exception {
        Instant base = Instant.parse("2026-12-01T00:00:00Z");
        for (int i = 0; i < 24; i++) {
            saveJobWithTimestamps(
                    "dec-job-" + i,
                    JobStatus.APPROVED,
                    base.plus(i, ChronoUnit.DAYS).plus(9, ChronoUnit.HOURS),
                    base.minus(5, ChronoUnit.DAYS));
        }

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-01T00:00:00Z")
                        .param("to", "2026-12-31T23:59:59Z"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(24)));
    }

    @Test
    void rangeQueryReturns400OnMissingBoundInvalidFormatOrInvertedRange() throws Exception {
        mockMvc.perform(get("/api/v1/carousels").param("from", "2026-12-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Both 'from' and 'to'")));

        mockMvc.perform(get("/api/v1/carousels").param("to", "2027-01-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Both 'from' and 'to'")));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "not-a-date")
                        .param("to", "2027-01-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Invalid 'from'")));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-01T00:00:00")
                        .param("to", "2027-01-01T00:00:00Z"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Invalid 'from'")));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-01")
                        .param("to", "2027-01-01")
                        .param("tz", "Not/AZone"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("Invalid 'tz'")));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2027-01-01")
                        .param("to", "2026-12-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("strictly before")));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-01")
                        .param("to", "2026-12-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("strictly before")));
    }

    @Test
    void rangeQueryRespectsTzParamForDateOnlyBounds() throws Exception {
        // 2026-12-31 in Asia/Kolkata (+05:30) is [2026-12-30T18:30:00Z, 2026-12-31T18:30:00Z)
        saveJobWithTimestamps(
                "ist-early-morning",
                JobStatus.APPROVED,
                Instant.parse("2026-12-30T19:00:00Z"),
                Instant.parse("2026-12-30T00:00:00Z"));
        saveJobWithTimestamps(
                "ist-before-midnight",
                JobStatus.APPROVED,
                Instant.parse("2026-12-30T18:00:00Z"),
                Instant.parse("2026-12-30T00:00:00Z"));

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-31")
                        .param("to", "2027-01-01")
                        .param("tz", "Asia/Kolkata"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].topic").value("ist-early-morning"));
    }

    @Test
    void rangeQueryConvertsOffsetDatetimeBoundsToUtcInstant() throws Exception {
        OffsetDateTime fromUtc = OffsetDateTime.parse("2026-12-10T12:00:00+00:00");
        OffsetDateTime toUtc = OffsetDateTime.parse("2026-12-10T14:00:00+00:00");
        Instant inside = fromUtc.plusHours(1).toInstant();
        Instant outside = toUtc.plusHours(1).toInstant();

        saveJobWithTimestamps("inside-offset-range", JobStatus.APPROVED, inside, inside.minus(1, ChronoUnit.DAYS));
        saveJobWithTimestamps("outside-offset-range", JobStatus.APPROVED, outside, outside.minus(1, ChronoUnit.DAYS));

        // Express the same window with a -05:00 offset
        String fromMinus5 = "2026-12-10T07:00:00-05:00";
        String toMinus5 = "2026-12-10T09:00:00-05:00";

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", fromMinus5)
                        .param("to", toMinus5))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].topic").value("inside-offset-range"));
    }
}
