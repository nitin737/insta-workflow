package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.DeckFormat;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.core.io.ClassPathResource;

import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AutoQueueTopicInventionServiceTests {

    @Test
    void sanitizesCapsDeduplicatesAndNormalizesPromptLineEndings() {
        ChatModel chatModel = mock(ChatModel.class);
        AtomicReference<String> capturedPrompt = new AtomicReference<>();
        String longTopic = "A".repeat(220);
        String json = """
                {
                  "topics": [
                    "  Go context\\ncancellation\\tpatterns  ",
                    "go context cancellation patterns",
                    "Existing Duplicate Topic",
                    "%s"
                  ]
                }
                """.formatted(longTopic);

        when(chatModel.call(any(Prompt.class))).thenAnswer(inv -> {
            Prompt p = inv.getArgument(0);
            capturedPrompt.set(p.getContents().replace("\r\n", "\n"));
            return new ChatResponse(List.of(new Generation(new AssistantMessage(json))));
        });

        AutoQueueTopicInventionService service = new AutoQueueTopicInventionService(
                chatModel,
                new ClassPathResource("prompts/auto-queue-topic-invention-prompt.st"));

        List<String> invented = service.inventTopics(
                DeckFormat.TUTORIAL,
                "Go Bites",
                "educational",
                3,
                List.of("existing duplicate topic"));

        assertThat(capturedPrompt.get()).contains("Deck Format: TUTORIAL");
        assertThat(capturedPrompt.get()).contains("existing duplicate topic");
        assertThat(invented).hasSize(2);
        assertThat(invented.get(0)).isEqualTo("Go context cancellation patterns");
        assertThat(invented.get(1)).hasSize(AutoQueueTopicInventionService.MAX_TOPIC_LENGTH);
    }

    @Test
    void mapsGemini429ToAiQuotaExceededException() {
        ChatModel chatModel = mock(ChatModel.class);
        when(chatModel.call(any(Prompt.class))).thenThrow(new RuntimeException(
                "429 RESOURCE_EXHAUSTED: You exceeded your current quota for model: gemini-3.5-flash, limit: 20. Please retry in 2m5.2s."));

        AutoQueueTopicInventionService service = new AutoQueueTopicInventionService(
                chatModel,
                new ClassPathResource("prompts/auto-queue-topic-invention-prompt.st"));

        assertThatThrownBy(() -> service.inventTopics(
                DeckFormat.COMPARISON, "Go Bites", "punchy", 2, List.of()))
                .isInstanceOf(AiQuotaExceededException.class)
                .satisfies(ex -> {
                    AiQuotaExceededException q = (AiQuotaExceededException) ex;
                    assertThat(q.getModel()).isEqualTo("gemini-3.5-flash");
                    assertThat(q.getLimit()).isEqualTo(20);
                    assertThat(q.getRetryAfterSeconds()).isEqualTo(126L);
                });
    }

    @Test
    void rejectsOutOfRangeCount() {
        ChatModel chatModel = mock(ChatModel.class);
        AutoQueueTopicInventionService service = new AutoQueueTopicInventionService(
                chatModel,
                new ClassPathResource("prompts/auto-queue-topic-invention-prompt.st"));

        assertThatThrownBy(() -> service.inventTopics(DeckFormat.TUTORIAL, "Go Bites", "educational", 0, List.of()))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.inventTopics(DeckFormat.TUTORIAL, "Go Bites", "educational", 11, List.of()))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
