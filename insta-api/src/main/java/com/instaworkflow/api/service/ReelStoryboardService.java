package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.ReelStoryboard;
import com.instaworkflow.api.dto.SlideBlock;
import com.instaworkflow.api.dto.SlideCta;
import com.instaworkflow.api.dto.SlidePoint;
import com.instaworkflow.api.dto.SlideResource;
import com.instaworkflow.api.dto.VideoProbe;
import com.instaworkflow.api.entity.Job;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@Service
public class ReelStoryboardService {

    private static final Logger log = LoggerFactory.getLogger(ReelStoryboardService.class);

    public static final int MIN_SCENES = 3;
    public static final int MAX_SCENES = 8;
    public static final double MIN_SCENE_DURATION = 2.0;
    public static final double MAX_SCENE_DURATION = 8.0;
    public static final double OUTRO_DURATION_SECONDS = 2.5;
    public static final int MAX_HEADLINE_LENGTH = 100;

    private final ChatModel chatModel;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Resource promptResource = new ClassPathResource("prompts/reel-storyboard-prompt.st");

    @Autowired
    public ReelStoryboardService(ChatModel chatModel) {
        this.chatModel = chatModel;
    }

    public static double resolveTargetDurationSeconds(Double raw) {
        if (raw == null) {
            return VideoProbe.DEFAULT_DURATION_SECONDS;
        }
        if (!Double.isFinite(raw)
                || raw < VideoProbe.MIN_DURATION_SECONDS
                || raw > VideoProbe.MAX_DURATION_SECONDS) {
            throw new IllegalArgumentException(
                    "targetDurationSeconds must be between 3 and 60 seconds (got " + raw + ").");
        }
        return raw;
    }

    public ReelStoryboard generateFreshStoryboard(
            String topic,
            String pillar,
            String tone,
            double targetDurationSeconds,
            String audioTrackId,
            boolean includeOutro) {
        double validatedTarget = resolveTargetDurationSeconds(targetDurationSeconds);
        String safePillar = (pillar != null && !pillar.isBlank()) ? pillar : "Go Bites";
        String safeTone = (tone != null && !tone.isBlank()) ? tone : "educational";

        var outputConverter = new BeanOutputConverter<>(ReelStoryboardPayload.class);
        var promptTemplate = new PromptTemplate(promptResource);
        var prompt = promptTemplate.create(Map.of(
                "topic", topic,
                "pillar", safePillar,
                "tone", safeTone,
                "targetDurationSeconds", validatedTarget,
                "format", outputConverter.getFormat()));

        log.info("Generating fresh REEL storyboard for topic='{}' (targetDurationSeconds={}, includeOutro={})",
                topic, validatedTarget, includeOutro);

        String response;
        try {
            response = chatModel.call(prompt).getResult().getOutput().getText();
        } catch (Exception ex) {
            GeminiErrorParser.parseQuotaExceeded(ex).ifPresent(quotaEx -> {
                throw quotaEx;
            });
            throw new IllegalArgumentException(
                    "Failed to generate Reel storyboard from AI model: " + SecretRedactor.redact(ex.getMessage()), ex);
        }
        if (response == null || response.isBlank()) {
            throw new IllegalArgumentException("AI model returned an empty Reel storyboard response.");
        }

        ReelStoryboardPayload payload;
        try {
            payload = outputConverter.convert(response);
        } catch (Exception ex) {
            throw new IllegalArgumentException(
                    "AI model returned malformed Reel storyboard JSON: " + SecretRedactor.redact(ex.getMessage()), ex);
        }
        if (payload == null || payload.scenes() == null || payload.scenes().isEmpty()) {
            throw new IllegalArgumentException("AI model returned a Reel storyboard with no scenes.");
        }
        if (payload.scenes().size() < MIN_SCENES) {
            throw new IllegalArgumentException(
                    "Reel storyboard requires at least " + MIN_SCENES + " scenes (got " + payload.scenes().size() + ").");
        }

        List<ReelScenePayload> trimmed = payload.scenes().size() > MAX_SCENES
                ? payload.scenes().subList(0, MAX_SCENES)
                : payload.scenes();

        List<Double> rawDurations = new ArrayList<>(trimmed.size());
        double defaultPerScene = Math.max(MIN_SCENE_DURATION,
                Math.min(MAX_SCENE_DURATION,
                        (validatedTarget - (includeOutro ? OUTRO_DURATION_SECONDS : 0.0)) / trimmed.size()));
        for (ReelScenePayload s : trimmed) {
            double d = (s != null && s.durationSeconds() != null && Double.isFinite(s.durationSeconds()))
                    ? s.durationSeconds()
                    : defaultPerScene;
            rawDurations.add(d);
        }
        List<Double> clampedDurations = normalizeDurations(rawDurations, includeOutro);

        List<ReelStoryboard.ReelScene> scenes = new ArrayList<>(trimmed.size());
        for (int i = 0; i < trimmed.size(); i++) {
            ReelScenePayload rawScene = trimmed.get(i);
            if (rawScene == null) {
                throw new IllegalArgumentException("Reel storyboard contains a null scene at index " + i + ".");
            }
            String headline = truncateHeadline(rawScene.headline(), "Slide " + (i + 1));
            String body = rawScene.body() != null ? rawScene.body().trim() : null;
            String code = (rawScene.code() != null && !rawScene.code().isBlank())
                    ? CodeValidationService.stripMarkdownFences(rawScene.code())
                    : null;
            String language = (rawScene.language() != null && !rawScene.language().isBlank())
                    ? rawScene.language().trim()
                    : "go";
            List<String> bullets = rawScene.bullets() != null
                    ? rawScene.bullets().stream()
                            .filter(b -> b != null && !b.isBlank())
                            .map(String::trim)
                            .toList()
                    : List.of();
            double duration = clampedDurations.get(i);

            SlideBlock block = toSlideBlock(headline, body, code, language, bullets, i == trimmed.size() - 1);
            scenes.add(new ReelStoryboard.ReelScene(headline, body, code, language, bullets, duration, block));
        }

        double total = computeTotalDuration(clampedDurations, includeOutro);
        List<String> hashtags = payload.hashtags() != null
                ? payload.hashtags().stream()
                        .filter(h -> h != null && !h.isBlank())
                        .map(h -> h.trim().replaceFirst("^#+", ""))
                        .filter(h -> !h.isEmpty())
                        .toList()
                : List.of();

        return new ReelStoryboard(
                payload.topic() != null && !payload.topic().isBlank() ? payload.topic().trim() : topic,
                payload.caption() != null ? payload.caption().trim() : null,
                hashtags,
                scenes,
                includeOutro,
                normalizeAudioTrackId(audioTrackId),
                total);
    }

    /**
     * Deterministically maps an existing carousel job's {@code carouselJson} into a Reel storyboard
     * with ZERO LLM calls.
     */
    public ReelStoryboard buildFromCarousel(
            Job source,
            double targetDurationSeconds,
            String audioTrackId,
            boolean includeOutro) {
        double validatedTarget = resolveTargetDurationSeconds(targetDurationSeconds);
        String json = source.getCarouselJson();
        if (json == null || json.isBlank()) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' has no renderable carousel JSON.");
        }

        final CarouselData sourceData;
        try {
            sourceData = objectMapper.readValue(json, CarouselData.class);
        } catch (Exception ex) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' carousel JSON could not be parsed.", ex);
        }
        if (sourceData == null) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' has no renderable slides.");
        }

        List<SlideBlock> blocks = extractSlideBlocks(sourceData);
        if (blocks.isEmpty()) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' has no renderable slides.");
        }
        if (blocks.size() < MIN_SCENES) {
            throw new IllegalArgumentException(
                    "Source job '" + source.getId() + "' must have at least " + MIN_SCENES
                            + " renderable slides for REEL repurposing (got " + blocks.size() + ").");
        }
        if (blocks.size() > MAX_SCENES) {
            blocks = new ArrayList<>(blocks.subList(0, MAX_SCENES));
        }

        double availableForScenes = validatedTarget - (includeOutro ? OUTRO_DURATION_SECONDS : 0.0);
        double perScene = availableForScenes / blocks.size();
        List<Double> rawDurations = new ArrayList<>(blocks.size());
        for (int i = 0; i < blocks.size(); i++) {
            rawDurations.add(perScene);
        }
        List<Double> clampedDurations = normalizeDurations(rawDurations, includeOutro);

        List<ReelStoryboard.ReelScene> scenes = new ArrayList<>(blocks.size());
        for (int i = 0; i < blocks.size(); i++) {
            SlideBlock sanitized = sanitizeSlideBlock(blocks.get(i));
            scenes.add(new ReelStoryboard.ReelScene(
                    extractHeadline(sanitized, source.getTopic(), i + 1),
                    null,
                    extractCode(sanitized),
                    extractLanguage(sanitized),
                    List.of(),
                    clampedDurations.get(i),
                    sanitized));
        }

        double total = computeTotalDuration(clampedDurations, includeOutro);
        List<String> hashtags = sourceData.hashtags() != null
                ? sourceData.hashtags()
                : (source.getHashtags() != null && !source.getHashtags().isBlank()
                        ? Arrays.stream(source.getHashtags().split(","))
                                .map(String::trim)
                                .filter(s -> !s.isEmpty())
                                .toList()
                        : List.of());

        String caption = source.getCaption() != null && !source.getCaption().isBlank()
                ? source.getCaption()
                : sourceData.caption();

        return new ReelStoryboard(
                sourceData.topic() != null && !sourceData.topic().isBlank() ? sourceData.topic() : source.getTopic(),
                caption,
                hashtags,
                scenes,
                includeOutro,
                normalizeAudioTrackId(audioTrackId),
                total);
    }

    private List<SlideBlock> extractSlideBlocks(CarouselData data) {
        if (data.slides() != null && !data.slides().isEmpty()) {
            return data.slides().stream().filter(java.util.Objects::nonNull).toList();
        }
        List<SlideBlock> legacy = new ArrayList<>();
        if (data.slide1() != null) {
            CarouselData.Slide1 s1 = data.slide1();
            legacy.add(new SlideBlock.RepoHeroSlide(
                    s1.owner(), s1.repo(), s1.stars(), s1.bigTitle(), s1.highlightedText(),
                    s1.description(), s1.about(), s1.tags(), s1.license(), s1.activity(),
                    s1.watchers(), s1.forks(), s1.latestRelease(), s1.contributorsCount(),
                    s1.langGoPct(), s1.langOtherPct(), s1.backgroundImage()));
        }
        if (data.slide2() != null) {
            CarouselData.Slide2 s2 = data.slide2();
            legacy.add(new SlideBlock.PainCureSlide(
                    s2.headline(), s2.pain(), s2.cure(), s2.features(), s2.backgroundImage()));
        }
        if (data.slide3() != null) {
            CarouselData.Slide3 s3 = data.slide3();
            legacy.add(new SlideBlock.CodeDiffSlide(
                    s3.headline(), s3.beforeCode(), s3.afterCode(), s3.takeaway(), "go", s3.backgroundImage()));
        }
        if (data.slide4() != null) {
            CarouselData.Slide4 s4 = data.slide4();
            legacy.add(new SlideBlock.DeepDiveGridSlide(
                    s4.headline(), s4.points(), s4.backgroundImage()));
        }
        if (data.slide5() != null) {
            CarouselData.Slide5 s5 = data.slide5();
            legacy.add(new SlideBlock.QuickstartCtaSlide(
                    s5.headline(), s5.quickstart(), s5.minimalSetup(), "go",
                    s5.resources(), s5.ctas(), s5.backgroundImage()));
        }
        return legacy;
    }

    private SlideBlock sanitizeSlideBlock(SlideBlock block) {
        if (block instanceof SlideBlock.RepoHeroSlide hero) {
            return new SlideBlock.RepoHeroSlide(
                    hero.owner(), hero.repo(), hero.stars(),
                    truncateHeadline(hero.bigTitle(), hero.repo()),
                    hero.highlightedText(), hero.description(), hero.about(),
                    hero.tags(), hero.license(), hero.activity(),
                    hero.watchers(), hero.forks(), hero.latestRelease(),
                    hero.contributorsCount(), hero.langGoPct(), hero.langOtherPct(),
                    hero.backgroundImage());
        }
        if (block instanceof SlideBlock.PainCureSlide pain) {
            return new SlideBlock.PainCureSlide(
                    truncateHeadline(pain.headline(), "Key Problem"),
                    pain.pain(), pain.cure(), pain.features(), pain.backgroundImage());
        }
        if (block instanceof SlideBlock.CodeDiffSlide diff) {
            return new SlideBlock.CodeDiffSlide(
                    truncateHeadline(diff.headline(), "Code Comparison"),
                    stripIfPresent(diff.beforeCode()),
                    stripIfPresent(diff.afterCode()),
                    diff.takeaway(), diff.language(), diff.backgroundImage());
        }
        if (block instanceof SlideBlock.DeepDiveGridSlide grid) {
            return new SlideBlock.DeepDiveGridSlide(
                    truncateHeadline(grid.headline(), "Key Takeaways"),
                    grid.points(), grid.backgroundImage());
        }
        if (block instanceof SlideBlock.DiagramSlide diagram) {
            return new SlideBlock.DiagramSlide(
                    truncateHeadline(diagram.headline(), "Architecture"),
                    diagram.nodes(), diagram.edges(), diagram.caption(), diagram.backgroundImage());
        }
        if (block instanceof SlideBlock.QuickstartCtaSlide cta) {
            return new SlideBlock.QuickstartCtaSlide(
                    truncateHeadline(cta.headline(), "Quickstart"),
                    stripIfPresent(cta.quickstart()),
                    stripIfPresent(cta.minimalSetup()),
                    cta.language(), cta.resources(), cta.ctas(), cta.backgroundImage());
        }
        if (block instanceof SlideBlock.StepCodeSlide step) {
            int safeStep = step.stepNumber() != null ? step.stepNumber() : 1;
            return new SlideBlock.StepCodeSlide(
                    safeStep,
                    truncateHeadline(step.headline(), "Step " + safeStep),
                    step.instruction(),
                    stripIfPresent(step.code()),
                    step.language(),
                    step.note(),
                    step.backgroundImage());
        }
        if (block instanceof SlideBlock.VsTableSlide vs) {
            return new SlideBlock.VsTableSlide(
                    truncateHeadline(vs.headline(), "Comparison"),
                    vs.optionALabel(),
                    vs.optionBLabel(),
                    vs.rows(),
                    vs.verdict(),
                    vs.backgroundImage());
        }
        if (block instanceof SlideBlock.HookStatSlide hook) {
            String variant = (hook.variant() == null || hook.variant().isBlank()) ? "stat" : hook.variant();
            return new SlideBlock.HookStatSlide(
                    variant,
                    hook.kicker(),
                    hook.value(),
                    truncateHeadline(hook.headline(), "Key Highlight"),
                    hook.attribution(),
                    hook.backgroundImage());
        }
        return block;
    }

    private SlideBlock toSlideBlock(
            String headline,
            String body,
            String code,
            String language,
            List<String> bullets,
            boolean isLast) {
        if (isLast && code != null && !code.isBlank()) {
            return new SlideBlock.QuickstartCtaSlide(
                    headline,
                    body != null ? body : "",
                    code,
                    language,
                    List.of(new SlideResource("Docs", "See caption for links"), new SlideResource("Save", "Bookmark for later")),
                    List.of(
                            new SlideCta("🔖", "Save this Reel"),
                            new SlideCta("💬", "Comment your take"),
                            new SlideCta("↗️", "Share with your team"),
                            new SlideCta("➕", "Follow for more")),
                    "/background.png");
        }
        if (code != null && !code.isBlank()) {
            return new SlideBlock.CodeDiffSlide(
                    headline,
                    body != null ? body : "",
                    code,
                    bullets.isEmpty() ? "" : bullets.get(0),
                    language,
                    "/background.png");
        }
        if (!bullets.isEmpty() && bullets.size() >= 3) {
            List<SlidePoint> points = new ArrayList<>();
            int count = Math.min(4, bullets.size());
            for (int i = 0; i < count; i++) {
                String b = bullets.get(i);
                points.add(new SlidePoint("Point " + (i + 1), b));
            }
            return new SlideBlock.DeepDiveGridSlide(headline, points, "/background.png");
        }
        List<String> features = new ArrayList<>(bullets);
        while (features.size() < 3) {
            features.add(features.isEmpty() && body != null && !body.isBlank() ? body : "Key takeaway");
        }
        return new SlideBlock.PainCureSlide(
                headline,
                body != null ? body : "",
                bullets.isEmpty() ? "" : bullets.get(0),
                features.subList(0, 3),
                "/background.png");
    }

    private static List<Double> normalizeDurations(List<Double> rawDurations, boolean includeOutro) {
        double outro = includeOutro ? OUTRO_DURATION_SECONDS : 0.0;
        List<Double> clamped = new ArrayList<>(rawDurations.size());
        double sum = 0.0;
        for (double d : rawDurations) {
            double c = Math.max(MIN_SCENE_DURATION, Math.min(MAX_SCENE_DURATION, roundToTenth(d)));
            clamped.add(c);
            sum += c;
        }
        double maxScenesBudget = VideoProbe.MAX_DURATION_SECONDS - outro;
        if (sum > maxScenesBudget) {
            double scale = maxScenesBudget / sum;
            sum = 0.0;
            for (int i = 0; i < clamped.size(); i++) {
                double scaled = Math.max(MIN_SCENE_DURATION, Math.min(MAX_SCENE_DURATION, Math.floor(clamped.get(i) * scale * 10.0) / 10.0));
                clamped.set(i, scaled);
                sum += scaled;
            }
        }
        return clamped;
    }

    private static double computeTotalDuration(List<Double> sceneDurations, boolean includeOutro) {
        double sum = includeOutro ? OUTRO_DURATION_SECONDS : 0.0;
        for (double d : sceneDurations) {
            sum += d;
        }
        return roundToTenth(sum);
    }

    private static double roundToTenth(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    public static String truncateHeadline(String raw, String fallback) {
        String candidate = (raw != null && !raw.isBlank()) ? raw.trim() : (fallback != null ? fallback.trim() : "Reel");
        if (candidate.length() <= MAX_HEADLINE_LENGTH) {
            return candidate;
        }
        return candidate.substring(0, MAX_HEADLINE_LENGTH).trim();
    }

    private static String stripIfPresent(String code) {
        if (code == null || code.isBlank()) {
            return code;
        }
        return CodeValidationService.stripMarkdownFences(code);
    }

    private static String extractHeadline(SlideBlock block, String fallbackTopic, int index) {
        if (block instanceof SlideBlock.RepoHeroSlide hero) return truncateHeadline(hero.bigTitle(), fallbackTopic);
        if (block instanceof SlideBlock.PainCureSlide pain) return truncateHeadline(pain.headline(), fallbackTopic);
        if (block instanceof SlideBlock.CodeDiffSlide diff) return truncateHeadline(diff.headline(), fallbackTopic);
        if (block instanceof SlideBlock.DeepDiveGridSlide grid) return truncateHeadline(grid.headline(), fallbackTopic);
        if (block instanceof SlideBlock.DiagramSlide diagram) return truncateHeadline(diagram.headline(), fallbackTopic);
        if (block instanceof SlideBlock.QuickstartCtaSlide cta) return truncateHeadline(cta.headline(), fallbackTopic);
        if (block instanceof SlideBlock.StepCodeSlide step) return truncateHeadline(step.headline(), fallbackTopic);
        if (block instanceof SlideBlock.VsTableSlide vs) return truncateHeadline(vs.headline(), fallbackTopic);
        if (block instanceof SlideBlock.HookStatSlide hook) return truncateHeadline(hook.headline(), fallbackTopic);
        return truncateHeadline(fallbackTopic, "Slide " + index);
    }

    private static String extractCode(SlideBlock block) {
        if (block instanceof SlideBlock.CodeDiffSlide diff) return diff.afterCode();
        if (block instanceof SlideBlock.QuickstartCtaSlide cta) return cta.minimalSetup();
        if (block instanceof SlideBlock.StepCodeSlide step) return step.code();
        return null;
    }

    private static String extractLanguage(SlideBlock block) {
        if (block instanceof SlideBlock.CodeDiffSlide diff) return diff.language();
        if (block instanceof SlideBlock.QuickstartCtaSlide cta) return cta.language();
        if (block instanceof SlideBlock.StepCodeSlide step) return step.language();
        return null;
    }

    private static String normalizeAudioTrackId(String raw) {
        if (raw == null || raw.isBlank()) {
            return "none";
        }
        return raw.trim();
    }

    public record ReelStoryboardPayload(
            String topic,
            String caption,
            List<String> hashtags,
            List<ReelScenePayload> scenes) {
    }

    public record ReelScenePayload(
            String headline,
            String body,
            String code,
            String language,
            List<String> bullets,
            Double durationSeconds) {
    }
}
