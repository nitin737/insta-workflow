package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.DeckFormat;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Opt-in, user-triggered Gemini topic invention helper for Auto-Queue.
 * <p>
 * Must NEVER be called automatically from unattended scheduled runs; only invoked
 * from explicit user button-click endpoints in {@code AutoQueueController}.
 */
@Service
public class AutoQueueTopicInventionService {

    private static final Logger log = LoggerFactory.getLogger(AutoQueueTopicInventionService.class);
    public static final int MAX_TOPIC_LENGTH = 180;
    public static final int MIN_INVENT_COUNT = 1;
    public static final int MAX_INVENT_COUNT = 10;
    private static final int MAX_EXCLUDE_ITEMS = 40;

    private final ChatModel chatModel;
    private final Resource promptResource;

    public AutoQueueTopicInventionService(
            ChatModel chatModel,
            @Value("classpath:prompts/auto-queue-topic-invention-prompt.st") Resource promptResource) {
        this.chatModel = chatModel;
        this.promptResource = promptResource;
    }

    public List<String> inventTopics(
            DeckFormat deckFormat,
            String pillar,
            String tone,
            int count,
            Collection<String> excludeTopics) {
        if (count < MIN_INVENT_COUNT || count > MAX_INVENT_COUNT) {
            throw new IllegalArgumentException(
                    "'count' must be between " + MIN_INVENT_COUNT + " and " + MAX_INVENT_COUNT + ".");
        }
        DeckFormat effectiveFormat = deckFormat != null ? deckFormat : DeckFormat.TUTORIAL;
        String effectivePillar = (pillar != null && !pillar.isBlank()) ? pillar.trim() : "Go Bites";
        String effectiveTone = (tone != null && !tone.isBlank()) ? tone.trim() : "educational";

        Set<String> seenLower = new HashSet<>();
        List<String> excludeLines = new ArrayList<>();
        if (excludeTopics != null) {
            for (String existing : excludeTopics) {
                String cleaned = sanitizeTopic(existing);
                if (!cleaned.isEmpty() && seenLower.add(cleaned.toLowerCase(Locale.ROOT))) {
                    if (excludeLines.size() < MAX_EXCLUDE_ITEMS) {
                        excludeLines.add("- " + cleaned);
                    }
                }
            }
        }
        String excludeBlock = excludeLines.isEmpty() ? "(none)" : String.join("\n", excludeLines);

        var outputConverter = new BeanOutputConverter<>(InventedTopicsPayload.class);
        var promptTemplate = new PromptTemplate(promptResource);
        var prompt = promptTemplate.create(Map.of(
                "count", count,
                "deckFormat", effectiveFormat.name(),
                "pillar", effectivePillar,
                "tone", effectiveTone,
                "excludeTopics", excludeBlock,
                "format", outputConverter.getFormat()));

        log.info("Invoking explicit Gemini topic invention (format={}, pillar={}, tone={}, count={})",
                effectiveFormat.name(), effectivePillar, effectiveTone, count);

        final String rawResponse;
        try {
            rawResponse = chatModel.call(prompt).getResult().getOutput().getText();
        } catch (RuntimeException ex) {
            GeminiErrorParser.parseQuotaExceeded(ex).ifPresent(quotaEx -> {
                throw quotaEx;
            });
            throw new IllegalStateException("Topic invention failed: " + SecretRedactor.redact(ex.getMessage()), ex);
        }

        final InventedTopicsPayload payload;
        try {
            payload = outputConverter.convert(rawResponse);
        } catch (RuntimeException ex) {
            throw new IllegalStateException(
                    "Topic invention returned an invalid payload: " + SecretRedactor.redact(ex.getMessage()), ex);
        }

        if (payload == null || payload.topics() == null || payload.topics().isEmpty()) {
            throw new IllegalStateException("Topic invention returned no topic suggestions.");
        }

        List<String> cleanedResults = new ArrayList<>();
        for (String candidate : payload.topics()) {
            String cleaned = sanitizeTopic(candidate);
            if (cleaned.isEmpty()) {
                continue;
            }
            String key = cleaned.toLowerCase(Locale.ROOT);
            if (seenLower.add(key)) {
                cleanedResults.add(cleaned);
                if (cleanedResults.size() >= count) {
                    break;
                }
            }
        }

        if (cleanedResults.isEmpty()) {
            throw new IllegalStateException("Topic invention produced only duplicate or empty suggestions.");
        }
        return cleanedResults;
    }

    public static String sanitizeTopic(String raw) {
        if (raw == null) {
            return "";
        }
        // Strip control characters/newlines and collapse whitespace.
        String stripped = raw.replaceAll("[\\p{Cntrl}]+", " ").replaceAll("\\s+", " ").trim();
        if (stripped.length() > MAX_TOPIC_LENGTH) {
            stripped = stripped.substring(0, MAX_TOPIC_LENGTH).trim();
        }
        return stripped;
    }

    public record InventedTopicsPayload(List<String> topics) {
    }
}
