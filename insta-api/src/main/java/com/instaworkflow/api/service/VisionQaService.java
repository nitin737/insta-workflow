package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.MediaFormat;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.content.Media;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.stereotype.Service;
import org.springframework.util.MimeType;
import org.springframework.util.MimeTypeUtils;

import java.util.List;

@Service
public class VisionQaService {

    private static final Logger log = LoggerFactory.getLogger(VisionQaService.class);

    public static final int UNSCORED = -1;

    private final ChatModel chatModel;
    private final boolean enabled;

    public VisionQaService(
            ChatModel chatModel,
            @Value("${app.qa.vision-enabled:false}") boolean enabled) {
        this.chatModel = chatModel;
        this.enabled = enabled;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public QaReport inspectSlide(byte[] pngBytes, int slideNumber) {
        return inspectSlide(pngBytes, slideNumber, MediaFormat.CAROUSEL, MediaFormat.ASPECT_1_1, MimeTypeUtils.IMAGE_PNG);
    }

    public QaReport inspectSlide(
            byte[] imageBytes,
            int slideNumber,
            MediaFormat mediaFormat,
            String aspectRatio,
            MimeType mimeType) {
        if (!enabled || imageBytes == null || imageBytes.length == 0) {
            return new QaReport(UNSCORED, "Vision QA skipped");
        }
        if (mimeType == null || (!MimeTypeUtils.IMAGE_PNG.equalsTypeAndSubtype(mimeType)
                && !MimeTypeUtils.IMAGE_JPEG.equalsTypeAndSubtype(mimeType))) {
            log.warn("Vision QA skipped for slide {}: unsupported media type {}", slideNumber, mimeType);
            return new QaReport(UNSCORED, "Vision QA skipped: unsupported media type");
        }
        try {
            MediaFormat effectiveFormat = mediaFormat != null ? mediaFormat : MediaFormat.CAROUSEL;
            String effectiveAspectRatio = effectiveFormat == MediaFormat.CAROUSEL
                    ? MediaFormat.ASPECT_1_1
                    : MediaFormat.resolveAspectRatio(effectiveFormat, aspectRatio);
            int[] dimensions = MediaFormat.dimensionsForAspectRatio(effectiveAspectRatio);
            String promptText = buildPrompt(effectiveFormat, effectiveAspectRatio, dimensions[0], dimensions[1], slideNumber);

            var media = new Media(mimeType, new ByteArrayResource(imageBytes));
            var message = UserMessage.builder()
                    .text(promptText)
                    .media(List.of(media))
                    .build();

            String reply = chatModel.call(new Prompt(message)).getResult().getOutput().getText();
            int score = parseLeadingScore(reply);
            return new QaReport(score, reply != null ? SecretRedactor.redact(reply.trim()) : "OK");
        } catch (Exception e) {
            String safeMessage = GeminiErrorParser.parseQuotaExceeded(e)
                    .map(AiQuotaExceededException::getMessage)
                    .orElseGet(() -> SecretRedactor.redact(e.getMessage()));
            log.warn("Vision QA failed for slide {}: {}", slideNumber, safeMessage);
            return new QaReport(UNSCORED, "Vision QA unavailable: " + safeMessage);
        }
    }

    String buildPrompt(MediaFormat format, String aspectRatio, int width, int height, int slideNumber) {
        String dims = width + "x" + height;
        String suffix = " Reply with a score 1-100 on the first line (e.g. '95') followed by a one-sentence note.";
        return switch (format) {
            case CAROUSEL -> "Inspect this " + dims + " Instagram carousel slide #" + slideNumber
                    + " for text clipping, overlapping elements, code block truncation, or unreadable contrast."
                    + suffix;
            case SINGLE_IMAGE -> "Inspect this " + dims + " (" + aspectRatio + ") Instagram single-image post"
                    + " for text clipping, overlapping elements, unreadable contrast, and balanced edge padding / crop-safe framing."
                    + suffix;
            case STORY -> "Inspect this " + dims + " (9:16) Instagram Story frame"
                    + " for safe-zone intrusion (no text, logos, or focal content inside the top 260px header or bottom 260px reply bar),"
                    + " text clipping, overlapping elements, or unreadable contrast."
                    + suffix;
            case REEL -> "Inspect this " + dims + " (9:16) Instagram Reel cover frame"
                    + " for safe-zone intrusion (no text, logos, or focal content inside the top 260px header or bottom 260px chrome area),"
                    + " 4:5 center-grid legibility, text clipping, overlapping elements, or unreadable contrast."
                    + suffix;
            case THREADS_TEXT -> throw new IllegalArgumentException(
                    "THREADS_TEXT jobs do not support Vision QA.");
        };
    }

    private int parseLeadingScore(String text) {
        if (text == null || text.isBlank()) {
            return 90;
        }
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
