package com.instaworkflow.api.service;

import com.google.genai.errors.ApiException;
import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsPostStyle;
import com.instaworkflow.api.repository.JobRepository;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.core.io.ClassPathResource;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ThreadsTextGenerationServiceTest {

    private static ChatResponse jsonResponse(String text) {
        String payload = """
                {"text":"%s","hookAngle":"concise","suggestedStyle":"TIP"}
                """.formatted(text.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n"));
        return new ChatResponse(List.of(new Generation(new AssistantMessage(payload))));
    }

    @Test
    void retriesOnceWhenOver500CharsThenSavesValidThreadsTextJob() {
        ChatModel chatModel = mock(ChatModel.class);
        JobRepository jobRepository = mock(JobRepository.class);
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> {
            Job job = inv.getArgument(0);
            job.setId(UUID.randomUUID());
            return job;
        });

        String tooLong = "a".repeat(540);
        String valid = "b".repeat(320);
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(jsonResponse(tooLong))
                .thenReturn(jsonResponse(valid));

        ThreadsTextGenerationService service = new ThreadsTextGenerationService(
                chatModel,
                jobRepository,
                new ClassPathResource("prompts/threads-text-post-prompt.st"));

        UUID accountId = UUID.randomUUID();
        Instant scheduledAt = Instant.parse("2027-01-03T03:30:00Z");

        Job saved = service.generateAndSaveJob(
                1L, accountId, "kit-1", "Go context deadlines",
                ThreadsPostStyle.TIP, "Go Bites", "punchy", scheduledAt, null);

        verify(chatModel, times(2)).call(any(Prompt.class));
        assertThat(saved.getMediaFormat()).isEqualTo("THREADS_TEXT");
        assertThat(saved.getStatus()).isEqualTo(JobStatus.COMPLETED);
        assertThat(saved.isPublishToThreads()).isTrue();
        assertThat(saved.getThreadsStatus()).isNull();
        assertThat(saved.getThreadsAccountId()).isEqualTo(accountId);
        assertThat(saved.getThreadsText()).isEqualTo(valid);
        assertThat(saved.getImageUrls()).isNull();
        assertThat(saved.getVideoUrl()).isNull();
    }

    @Test
    void failsAfterTwoInvalidAttemptsWithTooManyUrls() {
        ChatModel chatModel = mock(ChatModel.class);
        JobRepository jobRepository = mock(JobRepository.class);

        String sixUrls = "https://a.dev https://b.dev https://c.dev https://d.dev https://e.dev https://f.dev";
        when(chatModel.call(any(Prompt.class)))
                .thenReturn(jsonResponse(sixUrls))
                .thenReturn(jsonResponse(sixUrls));

        ThreadsTextGenerationService service = new ThreadsTextGenerationService(
                chatModel,
                jobRepository,
                new ClassPathResource("prompts/threads-text-post-prompt.st"));

        assertThatThrownBy(() -> service.generateAndSaveJob(
                1L, UUID.randomUUID(), null, "Too many links",
                ThreadsPostStyle.LIST_SHORT, "Go Bites", "educational", Instant.now(), null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("after 2 attempts");

        verify(chatModel, times(2)).call(any(Prompt.class));
        verify(jobRepository, times(0)).save(any(Job.class));
    }

    @Test
    void mapsGemini429ViaGeminiErrorParserWithoutRetrying() {
        ChatModel chatModel = mock(ChatModel.class);
        JobRepository jobRepository = mock(JobRepository.class);

        ApiException quotaError = new ApiException(
                429,
                "RESOURCE_EXHAUSTED",
                "Quota exceeded for metric: requests, limit: 20, model: gemini-3.5-flash, retryable. Please retry in 45s.");
        when(chatModel.call(any(Prompt.class))).thenThrow(new RuntimeException("wrapper", quotaError));

        ThreadsTextGenerationService service = new ThreadsTextGenerationService(
                chatModel,
                jobRepository,
                new ClassPathResource("prompts/threads-text-post-prompt.st"));

        assertThatThrownBy(() -> service.generateAndSaveJob(
                1L, UUID.randomUUID(), null, "Quota test",
                ThreadsPostStyle.HOT_TAKE, "Go Bites", "bold", Instant.now(), null))
                .isInstanceOf(AiQuotaExceededException.class)
                .satisfies(ex -> {
                    AiQuotaExceededException q = (AiQuotaExceededException) ex;
                    assertThat(q.getRetryAfterSeconds()).isEqualTo(45L);
                    assertThat(q.getModel()).isEqualTo("gemini-3.5-flash");
                });

        verify(chatModel, times(1)).call(any(Prompt.class));
    }

    @Test
    void stripsFencesAndQuotesAndMediaFormatRejectsRenderer() {
        assertThat(ThreadsTextGenerationService.sanitizeGeneratedText("```\n\"Hello Threads\"\n```"))
                .isEqualTo("Hello Threads");
        assertThat(MediaFormat.THREADS_TEXT.isStaticSingleFrame()).isFalse();
        assertThat(MediaFormat.THREADS_TEXT.isReel()).isFalse();
        assertThatThrownBy(MediaFormat.THREADS_TEXT::rendererFormat)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("does not use a renderer");
    }
}
