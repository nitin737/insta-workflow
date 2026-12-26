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
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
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
            LocalDateTime scheduledAt,
            LocalDateTime createdAt) {
        Job job = new Job(topic, status);
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/slide1.png"));
        job.setScheduledAt(scheduledAt);
        Job saved = jobRepository.saveAndFlush(job);
        jdbcTemplate.update(
                "UPDATE jobs SET created_at = ? WHERE id = ?",
                Timestamp.valueOf(createdAt),
                saved.getId());
        return saved;
    }

    @Test
    void defaultListReturnsTop20OrderedByCreatedAtDescAndIncludesCreatedAtField() throws Exception {
        LocalDateTime base = LocalDateTime.of(2026, 12, 1, 8, 0);
        for (int i = 1; i <= 25; i++) {
            saveJobWithTimestamps("job-" + i, JobStatus.COMPLETED, null, base.plusHours(i));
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
                LocalDateTime.of(2026, 12, 15, 10, 0),
                LocalDateTime.of(2026, 11, 20, 9, 0));

        saveJobWithTimestamps(
                "unscheduled-created-in-dec",
                JobStatus.COMPLETED,
                null,
                LocalDateTime.of(2026, 12, 10, 12, 0));

        saveJobWithTimestamps(
                "scheduled-at-exact-from",
                JobStatus.PUBLISHED,
                LocalDateTime.of(2026, 12, 1, 0, 0),
                LocalDateTime.of(2026, 11, 1, 0, 0));

        // Exclusive `to` boundary — must NOT match
        saveJobWithTimestamps(
                "scheduled-at-exact-to",
                JobStatus.APPROVED,
                LocalDateTime.of(2027, 1, 1, 0, 0),
                LocalDateTime.of(2026, 12, 20, 0, 0));

        // Created in Dec, but scheduled in Jan — must NOT match Dec range
        saveJobWithTimestamps(
                "scheduled-in-jan-created-dec",
                JobStatus.APPROVED,
                LocalDateTime.of(2027, 1, 5, 9, 0),
                LocalDateTime.of(2026, 12, 12, 9, 0));

        // Unscheduled created in Nov — must NOT match Dec range
        saveJobWithTimestamps(
                "unscheduled-created-in-nov",
                JobStatus.COMPLETED,
                null,
                LocalDateTime.of(2026, 11, 29, 23, 59));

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
        LocalDateTime base = LocalDateTime.of(2026, 12, 1, 0, 0);
        for (int i = 0; i < 24; i++) {
            saveJobWithTimestamps(
                    "dec-job-" + i,
                    JobStatus.APPROVED,
                    base.plusDays(i).plusHours(9),
                    base.minusDays(5));
        }

        mockMvc.perform(get("/api/v1/carousels")
                        .param("from", "2026-12-01T00:00:00")
                        .param("to", "2026-12-31T23:59:59"))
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
    void rangeQueryConvertsOffsetDatetimeBoundsToServerZone() throws Exception {
        // Choose an explicit non-local offset so stripping vs converting produces distinct instants.
        ZoneId serverZone = ZoneId.systemDefault();
        OffsetDateTime fromUtc = OffsetDateTime.parse("2026-12-10T12:00:00+00:00");
        OffsetDateTime toUtc = OffsetDateTime.parse("2026-12-10T14:00:00+00:00");
        LocalDateTime insideServerLocal = fromUtc.plusHours(1).atZoneSameInstant(serverZone).toLocalDateTime();
        LocalDateTime outsideServerLocal = toUtc.plusHours(1).atZoneSameInstant(serverZone).toLocalDateTime();

        saveJobWithTimestamps("inside-offset-range", JobStatus.APPROVED, insideServerLocal, insideServerLocal.minusDays(1));
        saveJobWithTimestamps("outside-offset-range", JobStatus.APPROVED, outsideServerLocal, outsideServerLocal.minusDays(1));

        // Express the same window with a -05:00 offset so naive toLocalDateTime() would shift the range by 5h.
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
