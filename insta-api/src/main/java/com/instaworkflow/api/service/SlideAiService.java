package com.instaworkflow.api.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CaptionVariant;
import com.instaworkflow.api.dto.CaptionVariantsPayload;
import com.instaworkflow.api.dto.CaptionVariantsResponse;
import com.instaworkflow.api.dto.SingleSlidePayload;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.dto.SlideRevisionResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Synchronous per-slide AI revision and caption-variants service (INV-6).
 * Runs directly on the caller's request thread with zero virtual-thread executors
 * and zero Job persistence. Retries at most once on malformed or type-mismatched output.
 */
@Service
public class SlideAiService {

    private static final Logger log = LoggerFactory.getLogger(SlideAiService.class);

    public static final String DEFAULT_PILLAR = "Go Bites";
    public static final String DEFAULT_TONE = "educational";
    public static final int MAX_TOPIC_LENGTH = 200;
    public static final int MAX_INSTRUCTION_LENGTH = 400;
    public static final int MAX_NEIGHBOR_HEADLINE_LENGTH = 140;
    public static final int MIN_SLIDES = 1;
    public static final int MAX_SLIDES = 10;
    public static final int MAX_CAPTION_LENGTH = 2200;
    public static final int MAX_SLIDES_SUMMARY_CHARS = 2500;
    public static final int REQUIRED_VARIANT_COUNT = 3;
    public static final int MIN_HASHTAGS = 5;
    public static final int MAX_HASHTAGS = 8;
    public static final int MAX_ATTEMPTS = 2;

    private static final Resource SLIDE_REVISION_PROMPT =
            new ClassPathResource("prompts/slide-revision-prompt.st");
    private static final Resource CAPTION_VARIANTS_PROMPT =
            new ClassPathResource("prompts/caption-variants-prompt.st");

    private final ChatModel chatModel;
    private final CodeValidationService codeValidationService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public SlideAiService(ChatModel chatModel, CodeValidationService codeValidationService) {
        this.chatModel = chatModel;
        this.codeValidationService = codeValidationService;
    }

    public SlideRevisionResponse reviseSlide(SlideRevisionInput input) {
        validateRevisionInput(input);

        String pillar = blankToDefault(input.pillar(), DEFAULT_PILLAR);
        String tone = blankToDefault(input.tone(), DEFAULT_TONE);
        boolean isGo = pillar.toLowerCase(Locale.ROOT).contains("go");
        String requiredType = resolveSlideType(input.slide());
        String modeGuidance = input.mode() == RevisionMode.SHORTEN
                ? "Tighten copy and code so the slide is significantly shorter and fits comfortably inside a 1080x1080 frame with zero overflow while preserving the core technical point."
                : "Rewrite the slide with a sharper headline, clearer phrasing, and stronger developer value while keeping the exact same slide type and structure.";
        String instruction = input.instruction() != null && !input.instruction().isBlank()
                ? input.instruction().trim()
                : "(none)";
        String neighborSummary = formatNeighborContext(input.neighborContext());
        String slideJson = serializeSlide(input.slide());

        var outputConverter = new BeanOutputConverter<>(SingleSlidePayload.class);
        var schemaFormat = outputConverter.getFormat();
        var promptTemplate = new PromptTemplate(SLIDE_REVISION_PROMPT);

        String retryNote = "";
        String lastFailure = "Empty response from model.";

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            Prompt prompt = promptTemplate.create(Map.ofEntries(
                    Map.entry("mode", input.mode().name()),
                    Map.entry("modeGuidance", modeGuidance),
                    Map.entry("requiredType", requiredType),
                    Map.entry("topic", input.topic().trim()),
                    Map.entry("pillar", pillar),
                    Map.entry("tone", tone),
                    Map.entry("instruction", instruction),
                    Map.entry("neighborContext", neighborSummary),
                    Map.entry("slideJson", slideJson),
                    Map.entry("retryNote", retryNote),
                    Map.entry("format", schemaFormat)));

            String rawText = callChatModelText(prompt);
            if (rawText == null || rawText.isBlank()) {
                lastFailure = "Model returned an empty slide revision response.";
                retryNote = "RETRY CORRECTION: Previous output was empty. Return valid JSON matching the schema with slide.type=\"" + requiredType + "\".";
                log.warn("Slide revision attempt {}/{} returned empty output (expected type={})", attempt, MAX_ATTEMPTS, requiredType);
                continue;
            }

            SingleSlidePayload parsed;
            try {
                parsed = outputConverter.convert(rawText);
            } catch (RuntimeException ex) {
                lastFailure = "Model returned malformed JSON for slide revision.";
                retryNote = "RETRY CORRECTION: Previous output could not be parsed as valid SingleSlidePayload JSON. Return ONLY valid JSON with slide.type=\"" + requiredType + "\".";
                log.warn("Slide revision attempt {}/{} returned malformed JSON (expected type={}): {}",
                        attempt, MAX_ATTEMPTS, requiredType, SecretRedactor.redact(ex.getMessage()));
                continue;
            }

            if (parsed == null || parsed.slide() == null) {
                lastFailure = "Model response did not contain a 'slide' object.";
                retryNote = "RETRY CORRECTION: Previous output was missing the required 'slide' object with type=\"" + requiredType + "\".";
                log.warn("Slide revision attempt {}/{} missing slide payload (expected type={})", attempt, MAX_ATTEMPTS, requiredType);
                continue;
            }

            SlideBlock candidate = parsed.slide();
            if (candidate.getClass() != input.slide().getClass()) {
                String actualType = resolveSlideType(candidate);
                lastFailure = "Model returned mismatched slide type '" + actualType + "' (expected '" + requiredType + "').";
                retryNote = "RETRY CORRECTION: You returned type=\"" + actualType
                        + "\", which is forbidden. You MUST return slide.type=\"" + requiredType + "\".";
                log.warn("Slide revision attempt {}/{} returned mismatched type '{}' (expected '{}')",
                        attempt, MAX_ATTEMPTS, actualType, requiredType);
                continue;
            }

            CodeValidationService.BlockSanitizeResult sanitized =
                    codeValidationService.sanitizeBlock(candidate, isGo);
            String contractError = validatePostSanitizeInvariants(sanitized.block());
            if (contractError != null) {
                lastFailure = contractError;
                retryNote = "RETRY CORRECTION: " + contractError
                        + " Return valid JSON with slide.type=\"" + requiredType + "\".";
                log.warn("Slide revision attempt {}/{} failed post-sanitize invariant (type={}): {}",
                        attempt, MAX_ATTEMPTS, requiredType, contractError);
                continue;
            }
            return new SlideRevisionResponse(sanitized.block(), sanitized.warnings());
        }

        throw new SlideAiUpstreamException(lastFailure);
    }

    public CaptionVariantsResponse generateCaptionVariants(CaptionVariantsInput input) {
        validateCaptionInput(input);

        String pillar = blankToDefault(input.pillar(), DEFAULT_PILLAR);
        String tone = blankToDefault(input.tone(), DEFAULT_TONE);
        String slidesSummary = buildSlidesSummary(input.slides());
        String currentCaption = input.currentCaption() != null && !input.currentCaption().isBlank()
                ? input.currentCaption().trim()
                : "(none)";

        var outputConverter = new BeanOutputConverter<>(CaptionVariantsPayload.class);
        var schemaFormat = outputConverter.getFormat();
        var promptTemplate = new PromptTemplate(CAPTION_VARIANTS_PROMPT);

        String retryNote = "";
        String lastFailure = "Empty response from model.";

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            Prompt prompt = promptTemplate.create(Map.of(
                    "topic", input.topic().trim(),
                    "pillar", pillar,
                    "tone", tone,
                    "slidesSummary", slidesSummary,
                    "currentCaption", currentCaption,
                    "retryNote", retryNote,
                    "format", schemaFormat));

            String rawText = callChatModelText(prompt);
            if (rawText == null || rawText.isBlank()) {
                lastFailure = "Model returned an empty caption variants response.";
                retryNote = "RETRY CORRECTION: Previous output was empty. Return valid JSON with exactly 3 caption variants.";
                log.warn("Caption variants attempt {}/{} returned empty output", attempt, MAX_ATTEMPTS);
                continue;
            }

            CaptionVariantsPayload parsed;
            try {
                parsed = outputConverter.convert(rawText);
            } catch (RuntimeException ex) {
                lastFailure = "Model returned malformed JSON for caption variants.";
                retryNote = "RETRY CORRECTION: Previous output could not be parsed. Return ONLY valid JSON with exactly 3 variants.";
                log.warn("Caption variants attempt {}/{} returned malformed JSON: {}",
                        attempt, MAX_ATTEMPTS, SecretRedactor.redact(ex.getMessage()));
                continue;
            }

            try {
                List<CaptionVariant> normalized = normalizeAndValidateVariants(parsed);
                return new CaptionVariantsResponse(normalized);
            } catch (IllegalArgumentException ex) {
                lastFailure = ex.getMessage();
                retryNote = "RETRY CORRECTION: " + ex.getMessage()
                        + " Return exactly 3 variants, each with non-empty angle/hook/caption (<= 2200 chars) and 5 to 8 hashtags without '#'.";
                log.warn("Caption variants attempt {}/{} failed contract validation: {}",
                        attempt, MAX_ATTEMPTS, ex.getMessage());
            }
        }

        throw new SlideAiUpstreamException(lastFailure);
    }

    static String buildSlidesSummary(List<SlideBlock> slides) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < slides.size(); i++) {
            String line = (i + 1) + ". " + summarizeSlide(slides.get(i));
            if (sb.length() > 0) {
                if (sb.length() + 1 >= MAX_SLIDES_SUMMARY_CHARS) {
                    break;
                }
                sb.append('\n');
            }
            int remaining = MAX_SLIDES_SUMMARY_CHARS - sb.length();
            if (line.length() > remaining) {
                sb.append(line, 0, Math.max(0, remaining));
                break;
            }
            sb.append(line);
        }
        return sb.toString().stripTrailing();
    }

    private static String summarizeSlide(SlideBlock block) {
        return switch (block) {
            case SlideBlock.RepoHeroSlide hero -> joinParts("REPO_HERO",
                    firstNonBlank(hero.bigTitle(), hero.repo()),
                    hero.description());
            case SlideBlock.PainCureSlide pc -> joinParts("PAIN_CURE", pc.headline(), pc.cure());
            case SlideBlock.CodeDiffSlide diff -> joinParts("CODE_DIFF", diff.headline(), diff.takeaway());
            case SlideBlock.DeepDiveGridSlide grid -> joinParts("DEEP_DIVE_GRID",
                    grid.headline(),
                    grid.points() != null && !grid.points().isEmpty() && grid.points().get(0) != null
                            ? grid.points().get(0).title()
                            : null);
            case SlideBlock.DiagramSlide diag -> joinParts("DIAGRAM", diag.headline(), diag.caption());
            case SlideBlock.QuickstartCtaSlide cta -> joinParts("QUICKSTART_CTA", cta.headline(), cta.quickstart());
            case SlideBlock.StepCodeSlide step -> joinParts("STEP_CODE", step.headline(), step.instruction());
            case SlideBlock.VsTableSlide vs -> joinParts("VS_TABLE",
                    vs.headline(),
                    firstNonBlank(vs.verdict(),
                            (vs.optionALabel() != null && vs.optionBLabel() != null)
                                    ? vs.optionALabel() + " vs " + vs.optionBLabel()
                                    : null));
            case SlideBlock.HookStatSlide hook -> joinParts("HOOK_STAT", hook.value(), hook.headline());
            case SlideBlock.BentoGridSlide bento -> joinParts("BENTO_GRID", bento.headline(), bento.caption());
        };
    }

    private static String joinParts(String type, String primary, String secondary) {
        StringBuilder out = new StringBuilder('[' + type + ']');
        if (primary != null && !primary.isBlank()) {
            out.append(' ').append(collapseWhitespace(primary));
        }
        if (secondary != null && !secondary.isBlank()) {
            out.append(" — ").append(collapseWhitespace(secondary));
        }
        return out.toString();
    }

    private static String collapseWhitespace(String value) {
        return value.replaceAll("\\s+", " ").trim();
    }

    private static String firstNonBlank(String first, String second) {
        if (first != null && !first.isBlank()) {
            return first;
        }
        return second;
    }

    public static String resolveSlideType(SlideBlock block) {
        return switch (block) {
            case SlideBlock.RepoHeroSlide ignored -> "REPO_HERO";
            case SlideBlock.PainCureSlide ignored -> "PAIN_CURE";
            case SlideBlock.CodeDiffSlide ignored -> "CODE_DIFF";
            case SlideBlock.DeepDiveGridSlide ignored -> "DEEP_DIVE_GRID";
            case SlideBlock.DiagramSlide ignored -> "DIAGRAM";
            case SlideBlock.QuickstartCtaSlide ignored -> "QUICKSTART_CTA";
            case SlideBlock.StepCodeSlide ignored -> "STEP_CODE";
            case SlideBlock.VsTableSlide ignored -> "VS_TABLE";
            case SlideBlock.HookStatSlide ignored -> "HOOK_STAT";
            case SlideBlock.BentoGridSlide ignored -> "BENTO_GRID";
        };
    }

    private static List<CaptionVariant> normalizeAndValidateVariants(CaptionVariantsPayload payload) {
        if (payload == null || payload.variants() == null || payload.variants().size() != REQUIRED_VARIANT_COUNT) {
            int count = (payload == null || payload.variants() == null) ? 0 : payload.variants().size();
            throw new IllegalArgumentException(
                    "Model must return exactly " + REQUIRED_VARIANT_COUNT + " caption variants (got " + count + ").");
        }

        List<CaptionVariant> normalized = new ArrayList<>(REQUIRED_VARIANT_COUNT);
        for (int i = 0; i < payload.variants().size(); i++) {
            CaptionVariant v = payload.variants().get(i);
            if (v == null) {
                throw new IllegalArgumentException("Variant " + (i + 1) + " is null.");
            }
            String angle = v.angle() != null ? v.angle().trim() : "";
            String hook = v.hook() != null ? v.hook().trim() : "";
            String caption = v.caption() != null ? v.caption().trim() : "";
            if (angle.isEmpty()) {
                throw new IllegalArgumentException("Variant " + (i + 1) + " is missing 'angle'.");
            }
            if (hook.isEmpty()) {
                throw new IllegalArgumentException("Variant " + (i + 1) + " is missing 'hook'.");
            }
            if (caption.isEmpty()) {
                throw new IllegalArgumentException("Variant " + (i + 1) + " is missing 'caption'.");
            }
            if (caption.length() > MAX_CAPTION_LENGTH) {
                throw new IllegalArgumentException(
                        "Variant " + (i + 1) + " caption exceeds " + MAX_CAPTION_LENGTH + " characters.");
            }
            List<String> hashtags = normalizeHashtags(v.hashtags());
            if (hashtags.size() < MIN_HASHTAGS || hashtags.size() > MAX_HASHTAGS) {
                throw new IllegalArgumentException(
                        "Variant " + (i + 1) + " must include between " + MIN_HASHTAGS + " and "
                                + MAX_HASHTAGS + " hashtags (got " + hashtags.size() + ").");
            }
            normalized.add(new CaptionVariant(angle, hook, caption, hashtags));
        }
        return normalized;
    }

    private static List<String> normalizeHashtags(List<String> rawTags) {
        if (rawTags == null) {
            return List.of();
        }
        Set<String> seenLower = new LinkedHashSet<>();
        List<String> result = new ArrayList<>();
        for (String tag : rawTags) {
            if (tag == null) continue;
            String cleaned = tag.trim().replaceFirst("^#+", "").trim();
            if (cleaned.isEmpty()) continue;
            String key = cleaned.toLowerCase(Locale.ROOT);
            if (seenLower.add(key)) {
                result.add(cleaned);
            }
        }
        return result;
    }

    private static void validateRevisionInput(SlideRevisionInput input) {
        if (input == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        if (input.mode() == null) {
            throw new IllegalArgumentException("'mode' is required (REGENERATE or SHORTEN).");
        }
        if (input.slide() == null) {
            throw new IllegalArgumentException("'slide' is required.");
        }
        if (input.topic() == null || input.topic().isBlank()) {
            throw new IllegalArgumentException("'topic' is required and must be non-blank.");
        }
        if (input.topic().length() > MAX_TOPIC_LENGTH) {
            throw new IllegalArgumentException("'topic' must be at most " + MAX_TOPIC_LENGTH + " characters.");
        }
        if (input.instruction() != null && input.instruction().length() > MAX_INSTRUCTION_LENGTH) {
            throw new IllegalArgumentException("'instruction' must be at most " + MAX_INSTRUCTION_LENGTH + " characters.");
        }
        if (input.neighborContext() != null) {
            String prev = input.neighborContext().prevHeadline();
            String next = input.neighborContext().nextHeadline();
            if (prev != null && prev.length() > MAX_NEIGHBOR_HEADLINE_LENGTH) {
                throw new IllegalArgumentException(
                        "'neighborContext.prevHeadline' must be at most " + MAX_NEIGHBOR_HEADLINE_LENGTH + " characters.");
            }
            if (next != null && next.length() > MAX_NEIGHBOR_HEADLINE_LENGTH) {
                throw new IllegalArgumentException(
                        "'neighborContext.nextHeadline' must be at most " + MAX_NEIGHBOR_HEADLINE_LENGTH + " characters.");
            }
        }
    }

    private static void validateCaptionInput(CaptionVariantsInput input) {
        if (input == null) {
            throw new IllegalArgumentException("Request body is required.");
        }
        if (input.topic() == null || input.topic().isBlank()) {
            throw new IllegalArgumentException("'topic' is required and must be non-blank.");
        }
        if (input.topic().length() > MAX_TOPIC_LENGTH) {
            throw new IllegalArgumentException("'topic' must be at most " + MAX_TOPIC_LENGTH + " characters.");
        }
        if (input.slides() == null || input.slides().size() < MIN_SLIDES || input.slides().size() > MAX_SLIDES) {
            throw new IllegalArgumentException(
                    "'slides' must contain between " + MIN_SLIDES + " and " + MAX_SLIDES + " items.");
        }
        for (int i = 0; i < input.slides().size(); i++) {
            if (input.slides().get(i) == null) {
                throw new IllegalArgumentException("'slides[" + i + "]' must not be null.");
            }
        }
        if (input.currentCaption() != null && input.currentCaption().length() > MAX_CAPTION_LENGTH) {
            throw new IllegalArgumentException(
                    "'currentCaption' must be at most " + MAX_CAPTION_LENGTH + " characters.");
        }
    }

    private String callChatModelText(Prompt prompt) {
        ChatResponse response;
        try {
            response = chatModel.call(prompt);
        } catch (RuntimeException ex) {
            GeminiErrorParser.parseQuotaExceeded(ex).ifPresent(quotaEx -> {
                throw quotaEx;
            });
            throw new SlideAiUpstreamException(
                    "LLM invocation failed: " + SecretRedactor.redact(ex.getMessage()), ex);
        }
        if (response == null || response.getResult() == null || response.getResult().getOutput() == null) {
            return null;
        }
        return response.getResult().getOutput().getText();
    }

    private static String validatePostSanitizeInvariants(SlideBlock block) {
        if (block instanceof SlideBlock.VsTableSlide vs) {
            if (vs.rows() == null || vs.rows().isEmpty()) {
                return "VS_TABLE slide must contain between 1 and 6 non-null rows.";
            }
        } else if (block instanceof SlideBlock.BentoGridSlide bento) {
            if (bento.cells() == null || bento.cells().size() < 2 || bento.cells().size() > 3) {
                return "BENTO_GRID slide must contain between 2 and 3 cells.";
            }
        } else if (block instanceof SlideBlock.DiagramSlide diag) {
            if (diag.nodes() != null) {
                for (int i = 0; i < diag.nodes().size(); i++) {
                    SlideBlock.DiagramSlide.DiagramNode node = diag.nodes().get(i);
                    if (node == null || node.id() == null || node.id().isBlank() || node.label() == null) {
                        return "DIAGRAM node at index " + i + " must have non-blank 'id' and non-null 'label'.";
                    }
                }
            }
            if (diag.edges() != null) {
                for (int i = 0; i < diag.edges().size(); i++) {
                    SlideBlock.DiagramSlide.DiagramEdge edge = diag.edges().get(i);
                    if (edge == null || edge.from() == null || edge.from().isBlank()
                            || edge.to() == null || edge.to().isBlank()) {
                        return "DIAGRAM edge at index " + i + " must have non-blank 'from' and 'to'.";
                    }
                }
            }
        }
        return null;
    }

    private String serializeSlide(SlideBlock slide) {
        try {
            return objectMapper.writerFor(SlideBlock.class).writeValueAsString(slide);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Could not serialize 'slide' payload.", ex);
        }
    }

    private static String formatNeighborContext(NeighborContext ctx) {
        if (ctx == null) {
            return "(none)";
        }
        StringBuilder sb = new StringBuilder();
        if (ctx.prevHeadline() != null && !ctx.prevHeadline().isBlank()) {
            sb.append("Previous: ").append(ctx.prevHeadline().trim());
        }
        if (ctx.nextHeadline() != null && !ctx.nextHeadline().isBlank()) {
            if (sb.length() > 0) sb.append(" | ");
            sb.append("Next: ").append(ctx.nextHeadline().trim());
        }
        return sb.length() > 0 ? sb.toString() : "(none)";
    }

    private static String blankToDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    public enum RevisionMode {
        REGENERATE,
        SHORTEN;

        public static RevisionMode parseStrict(String raw) {
            if (raw == null || raw.isBlank()) {
                throw new IllegalArgumentException("'mode' is required (REGENERATE or SHORTEN).");
            }
            String normalized = raw.trim().toUpperCase(Locale.ROOT);
            return switch (normalized) {
                case "REGENERATE" -> REGENERATE;
                case "SHORTEN" -> SHORTEN;
                default -> throw new IllegalArgumentException(
                        "Invalid 'mode' value '" + raw + "'. Supported values: REGENERATE, SHORTEN.");
            };
        }
    }

    public record NeighborContext(String prevHeadline, String nextHeadline) {
    }

    public record SlideRevisionInput(
            RevisionMode mode,
            SlideBlock slide,
            String topic,
            String pillar,
            String tone,
            String instruction,
            NeighborContext neighborContext) {
    }

    public record CaptionVariantsInput(
            String topic,
            String pillar,
            String tone,
            List<SlideBlock> slides,
            String currentCaption) {
    }
}
