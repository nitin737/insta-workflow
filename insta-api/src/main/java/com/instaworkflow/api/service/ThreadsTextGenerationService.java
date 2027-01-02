package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.MediaFormat;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsPostStyle;
import com.instaworkflow.api.repository.JobRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Generates standalone {@code THREADS_TEXT} posts via Spring AI {@link ChatModel}
 * without ever invoking {@code RenderingService}, Playwright, or {@code StorageService}.
 */
@Service
public class ThreadsTextGenerationService {

    private static final Logger log = LoggerFactory.getLogger(ThreadsTextGenerationService.class);
    private static final int MAX_ATTEMPTS = 2; // 1 initial + at most 1 retry
    private static final Pattern CODE_FENCE_PATTERN = Pattern.compile("^```(?:[a-zA-Z0-9_-]+)?\\s*\\R?(.*?)\\R?```$", Pattern.DOTALL);

    private final ChatModel chatModel;
    private final JobRepository jobRepository;
    private final Resource promptResource;

    public ThreadsTextGenerationService(
            ChatModel chatModel,
            JobRepository jobRepository,
            @Value("classpath:prompts/threads-text-post-prompt.st") Resource promptResource) {
        this.chatModel = chatModel;
        this.jobRepository = jobRepository;
        this.promptResource = promptResource;
    }

    public Job generateAndSaveJob(
            Long tenantId,
            UUID threadsAccountId,
            String brandKitId,
            String topic,
            ThreadsPostStyle postStyle,
            String pillar,
            String tone,
            Instant scheduledAt,
            String repoContext) {
        if (topic == null || topic.isBlank()) {
            throw new IllegalArgumentException("Topic must not be blank for THREADS_TEXT generation.");
        }
        ThreadsPostStyle effectiveStyle = postStyle != null ? postStyle : ThreadsPostStyle.TIP;
        String effectivePillar = (pillar != null && !pillar.isBlank()) ? pillar.trim() : "Go Bites";
        String effectiveTone = (tone != null && !tone.isBlank()) ? tone.trim() : "educational";
        String effectiveRepoContext = (repoContext != null && !repoContext.isBlank())
                ? repoContext.trim()
                : "(No repository metadata attached.)";

        ThreadsTextPayload payload = generateValidatedPayload(
                topic.trim(),
                effectiveStyle,
                effectivePillar,
                effectiveTone,
                effectiveRepoContext);

        Job job = new Job(topic.trim(), JobStatus.COMPLETED);
        job.setTenantId(tenantId);
        job.setThreadsAccountId(threadsAccountId);
        job.setBrandKitId(brandKitId);
        job.setMediaFormat(MediaFormat.THREADS_TEXT.name());
        job.setPillar(effectivePillar);
        job.setTone(effectiveTone);
        job.setScheduledAt(scheduledAt);
        job.setThreadsText(payload.text());
        job.setPublishToThreads(true);
        job.setThreadsStatus(null); // Remains NULL until human approval sets PENDING
        job.setThreadsErrorMessage(null);
        return jobRepository.save(job);
    }

    ThreadsTextPayload generateValidatedPayload(
            String topic,
            ThreadsPostStyle postStyle,
            String pillar,
            String tone,
            String repoContext) {
        var outputConverter = new BeanOutputConverter<>(ThreadsTextPayload.class);
        var promptTemplate = new PromptTemplate(promptResource);

        String retryFeedback = "";
        RuntimeException lastValidationError = null;

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            var prompt = promptTemplate.create(Map.of(
                    "topic", topic,
                    "postStyle", postStyle.name(),
                    "pillar", pillar,
                    "tone", tone,
                    "repoContext", repoContext,
                    "retryFeedback", retryFeedback,
                    "format", outputConverter.getFormat()));

            final String rawResponse;
            try {
                rawResponse = chatModel.call(prompt).getResult().getOutput().getText();
            } catch (RuntimeException ex) {
                GeminiErrorParser.parseQuotaExceeded(ex).ifPresent(quotaEx -> {
                    throw quotaEx;
                });
                throw new IllegalStateException(
                        "Threads text generation failed: " + SecretRedactor.redact(ex.getMessage()), ex);
            }

            try {
                ThreadsTextPayload parsed = outputConverter.convert(rawResponse);
                String cleanedText = sanitizeGeneratedText(parsed != null ? parsed.text() : null);
                ThreadsTextHelper.validateExplicitText(cleanedText, true);
                String suggestedStyle = (parsed != null && parsed.suggestedStyle() != null && !parsed.suggestedStyle().isBlank())
                        ? parsed.suggestedStyle().trim()
                        : postStyle.name();
                String hookAngle = (parsed != null && parsed.hookAngle() != null)
                        ? parsed.hookAngle().trim()
                        : "";
                return new ThreadsTextPayload(cleanedText, hookAngle, suggestedStyle);
            } catch (RuntimeException ex) {
                lastValidationError = ex;
                String safeReason = SecretRedactor.redact(
                        ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName());
                if (attempt < MAX_ATTEMPTS) {
                    log.info("Retrying THREADS_TEXT generation once for topic='{}' after invalid output: {}",
                            topic, safeReason);
                    retryFeedback = "Previous attempt was rejected (" + safeReason
                            + "). Rewrite strictly between 1 and 500 characters with at most 5 unique URLs.";
                }
            }
        }

        String safeDetail = lastValidationError != null && lastValidationError.getMessage() != null
                ? SecretRedactor.redact(lastValidationError.getMessage())
                : "invalid output";
        throw new IllegalStateException(
                "Threads text generation failed validation after " + MAX_ATTEMPTS + " attempts: " + safeDetail,
                lastValidationError);
    }

    static String sanitizeGeneratedText(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        Matcher fenceMatcher = CODE_FENCE_PATTERN.matcher(trimmed);
        if (fenceMatcher.matches()) {
            trimmed = fenceMatcher.group(1).trim();
        }
        if (trimmed.length() >= 2
                && ((trimmed.startsWith("\"") && trimmed.endsWith("\""))
                || (trimmed.startsWith("'") && trimmed.endsWith("'")))) {
            trimmed = trimmed.substring(1, trimmed.length() - 1).trim();
        }
        return trimmed;
    }

    public record ThreadsTextPayload(String text, String hookAngle, String suggestedStyle) {
    }
}
