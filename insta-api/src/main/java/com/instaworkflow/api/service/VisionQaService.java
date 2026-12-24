package com.instaworkflow.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.content.Media;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.stereotype.Service;
import org.springframework.util.MimeTypeUtils;

import java.util.List;

@Service
public class VisionQaService {

    private static final Logger log = LoggerFactory.getLogger(VisionQaService.class);

    private final ChatModel chatModel;
    private final boolean enabled;

    public VisionQaService(
            ChatModel chatModel,
            @Value("${app.qa.vision-enabled:false}") boolean enabled) {
        this.chatModel = chatModel;
        this.enabled = enabled;
    }

    public QaReport inspectSlide(byte[] pngBytes, int slideNumber) {
        if (!enabled || pngBytes == null || pngBytes.length == 0) {
            return new QaReport(100, "Vision QA skipped");
        }
        try {
            var media = new Media(MimeTypeUtils.IMAGE_PNG, new ByteArrayResource(pngBytes));
            var message = UserMessage.builder()
                    .text("Inspect this 1080x1080 Instagram carousel slide #" + slideNumber
                            + " for text clipping, overlapping elements, or unreadable contrast. "
                            + "Reply with a score 1-100 on the first line (e.g. '95') followed by a one-sentence note.")
                    .media(List.of(media))
                    .build();

            String reply = chatModel.call(new Prompt(message)).getResult().getOutput().getText();
            int score = parseLeadingScore(reply);
            return new QaReport(score, reply != null ? reply.trim() : "OK");
        } catch (Exception e) {
            log.warn("Vision QA failed for slide {}: {}", slideNumber, e.getMessage());
            return new QaReport(100, "Vision QA unavailable: " + e.getMessage());
        }
    }

    private int parseLeadingScore(String text) {
        if (text == null || text.isBlank()) return 90;
        String firstToken = text.trim().split("\\s+")[0].replaceAll("[^0-9]", "");
        try {
            int val = Integer.parseInt(firstToken);
            return Math.max(0, Math.min(100, val));
        } catch (NumberFormatException e) {
            return 90;
        }
    }

    public record QaReport(int score, String notes) {
    }
}
