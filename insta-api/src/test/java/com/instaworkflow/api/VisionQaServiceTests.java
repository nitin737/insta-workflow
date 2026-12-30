package com.instaworkflow.api;

import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.service.VisionQaService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.util.MimeTypeUtils;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class VisionQaServiceTests {

    @Test
    void skipsWhenDisabledEmptyOrUnsupportedMimeType() {
        ChatModel chatModel = mock(ChatModel.class);

        VisionQaService disabled = new VisionQaService(chatModel, false);
        assertThat(disabled.inspectSlide(new byte[]{1, 2, 3}, 1)).isEqualTo(new VisionQaService.QaReport(100, "Vision QA skipped"));

        VisionQaService enabled = new VisionQaService(chatModel, true);
        assertThat(enabled.inspectSlide(new byte[0], 1)).isEqualTo(new VisionQaService.QaReport(100, "Vision QA skipped"));
        assertThat(enabled.inspectSlide(new byte[]{1, 2}, 1, MediaFormat.STORY, "9:16", MimeTypeUtils.IMAGE_GIF).notes())
                .contains("unsupported media type");

        verify(chatModel, never()).call(any(Prompt.class));
    }

    @Test
    void legacyTwoArgOverloadUsesPngAnd1080x1080Prompt() {
        ChatModel chatModel = mock(ChatModel.class);
        when(chatModel.call(any(Prompt.class))).thenReturn(chatReply("94\nLooks crisp."));

        VisionQaService service = new VisionQaService(chatModel, true);
        VisionQaService.QaReport report = service.inspectSlide(new byte[]{1, 2, 3}, 1);

        assertThat(report.score()).isEqualTo(94);
        UserMessage msg = captureUserMessage(chatModel);
        assertThat(msg.getText()).contains("1080x1080").contains("carousel slide #1");
        assertThat(msg.getMedia()).hasSize(1);
        assertThat(msg.getMedia().get(0).getMimeType()).isEqualTo(MimeTypeUtils.IMAGE_PNG);
    }

    @Test
    void supportsSingleImageAndStoryJpegWithSafeZonePrompt() {
        ChatModel chatModel = mock(ChatModel.class);
        when(chatModel.call(any(Prompt.class))).thenReturn(chatReply("88\nGood contrast."));

        VisionQaService service = new VisionQaService(chatModel, true);

        VisionQaService.QaReport singleReport = service.inspectSlide(
                new byte[]{4, 5, 6}, 1, MediaFormat.SINGLE_IMAGE, "4:5", MimeTypeUtils.IMAGE_JPEG);
        assertThat(singleReport.score()).isEqualTo(88);
        UserMessage singleMsg = captureUserMessage(chatModel);
        assertThat(singleMsg.getText()).contains("1080x1350").contains("4:5").contains("crop-safe");
        assertThat(singleMsg.getMedia().get(0).getMimeType()).isEqualTo(MimeTypeUtils.IMAGE_JPEG);

        ChatModel storyModel = mock(ChatModel.class);
        when(storyModel.call(any(Prompt.class))).thenReturn(chatReply("91\nSafe zones clear."));
        VisionQaService storyService = new VisionQaService(storyModel, true);

        VisionQaService.QaReport storyReport = storyService.inspectSlide(
                new byte[]{7, 8, 9}, 1, MediaFormat.STORY, "9:16", MimeTypeUtils.IMAGE_JPEG);
        assertThat(storyReport.score()).isEqualTo(91);
        UserMessage storyMsg = captureUserMessage(storyModel);
        assertThat(storyMsg.getText())
                .contains("1080x1920")
                .contains("250px")
                .contains("Story");
        assertThat(storyMsg.getMedia().get(0).getMimeType()).isEqualTo(MimeTypeUtils.IMAGE_JPEG);
    }

    @Test
    void redactsSecretsWhenModelCallThrows() {
        String secret = "EAAGm0PX4ZCps1234567890abcdef";
        ChatModel chatModel = mock(ChatModel.class);
        when(chatModel.call(any(Prompt.class))).thenThrow(new RuntimeException("auth failed access_token=" + secret));

        VisionQaService service = new VisionQaService(chatModel, true);
        VisionQaService.QaReport report = service.inspectSlide(
                new byte[]{1, 2, 3}, 1, MediaFormat.STORY, "9:16", MimeTypeUtils.IMAGE_JPEG);

        assertThat(report.score()).isEqualTo(100);
        assertThat(report.notes()).contains("[REDACTED]").doesNotContain(secret);
    }

    private static ChatResponse chatReply(String text) {
        return new ChatResponse(List.of(new Generation(new AssistantMessage(text))));
    }

    private static UserMessage captureUserMessage(ChatModel chatModel) {
        ArgumentCaptor<Prompt> captor = ArgumentCaptor.forClass(Prompt.class);
        verify(chatModel).call(captor.capture());
        return (UserMessage) captor.getValue().getInstructions().get(0);
    }
}
