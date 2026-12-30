package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.CarouselData;
import com.instaworkflow.api.dto.DeckFormat;
import com.instaworkflow.api.dto.SlideBlock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

@Service
public class CodeValidationService {

    private static final Logger log = LoggerFactory.getLogger(CodeValidationService.class);

    public static final int STEP_CODE_MIN_STEP = 1;
    public static final int STEP_CODE_MAX_STEP = 10;
    public static final int STEP_CODE_MAX_INSTRUCTION_CHARS = 220;
    public static final int CODE_MAX_LINES = 14;
    public static final int VS_TABLE_MIN_ROWS = 1;
    public static final int VS_TABLE_MAX_ROWS = 6;
    public static final int HOOK_STAT_MAX_VALUE_CHARS = 140;

    public ValidationResult sanitizeAndValidate(CarouselData data, String pillar) {
        return sanitizeAndValidate(data, pillar, DeckFormat.REPO_CARD_LEGACY);
    }

    public ValidationResult sanitizeAndValidate(CarouselData data, String pillar, DeckFormat deckFormat) {
        DeckFormat effectiveFormat = deckFormat != null ? deckFormat : DeckFormat.REPO_CARD_LEGACY;

        if (effectiveFormat.isNonRepo()) {
            int count = (data == null || data.slides() == null) ? 0 : data.slides().size();
            if (count < DeckFormat.MIN_SLIDE_COUNT || count > DeckFormat.MAX_SLIDE_COUNT) {
                throw new IllegalArgumentException(
                        "Deck format " + effectiveFormat.name() + " requires between "
                                + DeckFormat.MIN_SLIDE_COUNT + " and " + DeckFormat.MAX_SLIDE_COUNT
                                + " slides, but got " + count + ".");
            }
        }

        if (data == null) {
            return new ValidationResult(null, List.of());
        }

        List<String> warnings = new ArrayList<>();
        boolean isGo = pillar == null || pillar.toLowerCase(Locale.ROOT).contains("go");

        CarouselData.Slide3 slide3 = data.slide3();
        if (slide3 != null) {
            String before = cleanAndFormat(slide3.beforeCode(), isGo, "slide3.beforeCode", warnings);
            String after = cleanAndFormat(slide3.afterCode(), isGo, "slide3.afterCode", warnings);
            slide3 = slide3.toBuilder()
                    .beforeCode(before)
                    .afterCode(after)
                    .build();
        }

        CarouselData.Slide5 slide5 = data.slide5();
        if (slide5 != null) {
            String setup = cleanAndFormat(slide5.minimalSetup(), isGo, "slide5.minimalSetup", warnings);
            slide5 = slide5.toBuilder()
                    .minimalSetup(setup)
                    .build();
        }

        List<SlideBlock> sanitizedSlides = data.slides();
        if (data.slides() != null && !data.slides().isEmpty()) {
            sanitizedSlides = new ArrayList<>(data.slides().size());
            for (int i = 0; i < data.slides().size(); i++) {
                SlideBlock block = data.slides().get(i);
                if (block == null) {
                    if (effectiveFormat.isNonRepo()) {
                        throw new IllegalArgumentException(
                                "Deck format " + effectiveFormat.name() + " contains null slide at index "
                                        + i + " (slide count " + data.slides().size() + ").");
                    }
                    sanitizedSlides.add(null);
                    continue;
                }
                sanitizedSlides.add(sanitizeBlock(block, isGo, "slides[" + i + "]", warnings));
            }
        }

        CarouselData updated = data.toBuilder()
                .slide3(slide3)
                .slide5(slide5)
                .slides(sanitizedSlides)
                .build();
        return new ValidationResult(updated, warnings);
    }

    /**
     * Sanitizes a single {@link SlideBlock} (fence stripping, delimiter warning, optional Go formatting,
     * and v2 archetype density/bound warnings).
     */
    public BlockSanitizeResult sanitizeBlock(SlideBlock block, boolean defaultIsGo) {
        List<String> warnings = new ArrayList<>();
        SlideBlock sanitized = sanitizeBlock(block, defaultIsGo, "slide", warnings);
        return new BlockSanitizeResult(sanitized, warnings);
    }

    private SlideBlock sanitizeBlock(
            SlideBlock block,
            boolean defaultIsGo,
            String fieldPrefix,
            List<String> warnings) {
        if (block == null) {
            return null;
        }
        if (block instanceof SlideBlock.CodeDiffSlide diff) {
            boolean blockIsGo = resolveIsGo(diff.language(), defaultIsGo);
            String before = cleanAndFormat(diff.beforeCode(), blockIsGo, fieldPrefix + ".beforeCode", warnings);
            String after = cleanAndFormat(diff.afterCode(), blockIsGo, fieldPrefix + ".afterCode", warnings);
            return new SlideBlock.CodeDiffSlide(
                    diff.headline(), before, after, diff.takeaway(), diff.language(), diff.backgroundImage());
        }
        if (block instanceof SlideBlock.QuickstartCtaSlide cta) {
            boolean blockIsGo = resolveIsGo(cta.language(), defaultIsGo);
            String setup = cleanAndFormat(cta.minimalSetup(), blockIsGo, fieldPrefix + ".minimalSetup", warnings);
            return new SlideBlock.QuickstartCtaSlide(
                    cta.headline(), cta.quickstart(), setup, cta.language(),
                    cta.resources(), cta.ctas(), cta.backgroundImage());
        }
        if (block instanceof SlideBlock.StepCodeSlide step) {
            int rawStep = step.stepNumber() == null ? STEP_CODE_MIN_STEP : step.stepNumber();
            int normalizedStep = rawStep;
            if (step.stepNumber() == null) {
                warnAndLog(warnings, fieldPrefix + ".stepNumber is missing; defaulting to " + STEP_CODE_MIN_STEP);
                normalizedStep = STEP_CODE_MIN_STEP;
            } else if (rawStep < STEP_CODE_MIN_STEP || rawStep > STEP_CODE_MAX_STEP) {
                normalizedStep = Math.min(STEP_CODE_MAX_STEP, Math.max(STEP_CODE_MIN_STEP, rawStep));
                warnAndLog(warnings, fieldPrefix + ".stepNumber should be between "
                        + STEP_CODE_MIN_STEP + " and " + STEP_CODE_MAX_STEP
                        + " (got " + rawStep + ", clamped to " + normalizedStep + ")");
            }
            if (step.instruction() != null && step.instruction().length() > STEP_CODE_MAX_INSTRUCTION_CHARS) {
                warnAndLog(warnings, fieldPrefix + ".instruction exceeds " + STEP_CODE_MAX_INSTRUCTION_CHARS + " chars");
            }
            boolean blockIsGo = resolveIsGo(step.language(), defaultIsGo);
            String code = cleanAndFormat(step.code(), blockIsGo, fieldPrefix + ".code", warnings);
            if (code != null && countCodeLines(code) > CODE_MAX_LINES) {
                warnAndLog(warnings, fieldPrefix + ".code exceeds " + CODE_MAX_LINES + " lines");
            }
            return new SlideBlock.StepCodeSlide(
                    normalizedStep, step.headline(), step.instruction(),
                    code, step.language(), step.note(), step.backgroundImage());
        }
        if (block instanceof SlideBlock.VsTableSlide vs) {
            List<SlideBlock.VsTableSlide.ComparisonRow> normalizedRows = vs.rows();
            if (normalizedRows == null || normalizedRows.isEmpty()) {
                warnAndLog(warnings, fieldPrefix + ".rows requires between "
                        + VS_TABLE_MIN_ROWS + " and " + VS_TABLE_MAX_ROWS + " rows");
            } else {
                if (normalizedRows.size() > VS_TABLE_MAX_ROWS) {
                    warnAndLog(warnings, fieldPrefix + ".rows exceeds " + VS_TABLE_MAX_ROWS
                            + " rows (got " + normalizedRows.size() + ", truncated to " + VS_TABLE_MAX_ROWS + ")");
                    normalizedRows = normalizedRows.subList(0, VS_TABLE_MAX_ROWS);
                }
                List<SlideBlock.VsTableSlide.ComparisonRow> updatedRows = new ArrayList<>(normalizedRows.size());
                for (int r = 0; r < normalizedRows.size(); r++) {
                    SlideBlock.VsTableSlide.ComparisonRow row = normalizedRows.get(r);
                    if (row == null) {
                        warnAndLog(warnings, fieldPrefix + ".rows[" + r + "] is null; dropped");
                        continue;
                    }
                    String winner = row.winner();
                    if (winner != null) {
                        String trimmedWinner = winner.trim();
                        if (trimmedWinner.isEmpty()) {
                            winner = null;
                        } else {
                            String upper = trimmedWinner.toUpperCase(Locale.ROOT);
                            if (upper.equals("A") || upper.equals("B") || upper.equals("TIE")) {
                                winner = upper;
                            } else {
                                warnAndLog(warnings, fieldPrefix + ".rows[" + r + "].winner should be A, B, TIE, or null (got '" + winner + "'; reset to null)");
                                winner = null;
                            }
                        }
                    }
                    updatedRows.add(new SlideBlock.VsTableSlide.ComparisonRow(
                            row.criterion(), row.optionA(), row.optionB(), winner));
                }
                normalizedRows = updatedRows;
            }
            return new SlideBlock.VsTableSlide(
                    vs.headline(), vs.optionALabel(), vs.optionBLabel(),
                    normalizedRows, vs.verdict(), vs.backgroundImage());
        }
        if (block instanceof SlideBlock.HookStatSlide hook) {
            String variant = hook.variant();
            if (variant == null || variant.isBlank()) {
                variant = "stat";
            } else {
                String lower = variant.trim().toLowerCase(Locale.ROOT);
                if (lower.equals("stat") || lower.equals("quote")) {
                    variant = lower;
                } else {
                    warnAndLog(warnings, fieldPrefix + ".variant should be 'stat' or 'quote' (got '" + variant + "'; defaulted to 'stat')");
                    variant = "stat";
                }
            }
            String value = hook.value();
            if (value != null && value.length() > HOOK_STAT_MAX_VALUE_CHARS) {
                warnAndLog(warnings, fieldPrefix + ".value exceeds " + HOOK_STAT_MAX_VALUE_CHARS
                        + " chars (got " + value.length() + ", truncated to " + HOOK_STAT_MAX_VALUE_CHARS + ")");
                value = value.substring(0, HOOK_STAT_MAX_VALUE_CHARS);
            }
            return new SlideBlock.HookStatSlide(
                    variant, hook.kicker(), value,
                    hook.headline(), hook.attribution(), hook.backgroundImage());
        }
        return block;
    }

    private void warnAndLog(List<String> warnings, String message) {
        warnings.add(message);
        log.warn("Code validation warning: {}", message);
    }

    private static int countCodeLines(String code) {
        if (code == null || code.isBlank()) {
            return 0;
        }
        String normalized = code.replace("\r\n", "\n");
        if (normalized.endsWith("\n")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized.split("\n", -1).length;
    }

    private boolean resolveIsGo(String language, boolean defaultIsGo) {
        if (language == null || language.isBlank()) {
            return defaultIsGo;
        }
        return language.toLowerCase(Locale.ROOT).contains("go");
    }

    private String cleanAndFormat(String code, boolean isGo, String fieldName, List<String> warnings) {
        if (code == null || code.isBlank()) {
            return code;
        }
        String cleaned = stripMarkdownFences(code);
        if (!hasBalancedDelimiters(cleaned)) {
            warnings.add(fieldName + " has unbalanced brackets/braces");
            log.warn("Code validation warning: {} has unbalanced delimiters", fieldName);
        }
        if (isGo) {
            cleaned = tryGofmt(cleaned).orElse(cleaned);
        }
        return cleaned;
    }

    public static String stripMarkdownFences(String code) {
        String trimmed = code.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
        }
        return trimmed.trim();
    }

    public static boolean hasBalancedDelimiters(String code) {
        Deque<Character> stack = new ArrayDeque<>();
        boolean inDoubleQuote = false;
        boolean inBacktick = false;
        boolean escaped = false;

        for (int i = 0; i < code.length(); i++) {
            char c = code.charAt(i);
            if (escaped) {
                escaped = false;
                continue;
            }
            if (c == '\\' && inDoubleQuote) {
                escaped = true;
                continue;
            }
            if (c == '`' && !inDoubleQuote) {
                inBacktick = !inBacktick;
                continue;
            }
            if (c == '"' && !inBacktick) {
                inDoubleQuote = !inDoubleQuote;
                continue;
            }
            if (inDoubleQuote || inBacktick) {
                continue;
            }
            if (c == '{' || c == '(' || c == '[') {
                stack.push(c);
            } else if (c == '}' || c == ')' || c == ']') {
                if (stack.isEmpty()) return false;
                char open = stack.pop();
                if ((c == '}' && open != '{') || (c == ')' && open != '(') || (c == ']' && open != '[')) {
                    return false;
                }
            }
        }
        return stack.isEmpty() && !inDoubleQuote && !inBacktick;
    }

    private java.util.Optional<String> tryGofmt(String code) {
        try {
            Process proc = new ProcessBuilder("gofmt")
                    .redirectErrorStream(true)
                    .start();
            try (OutputStream os = proc.getOutputStream()) {
                os.write(code.getBytes(StandardCharsets.UTF_8));
            }
            if (proc.waitFor(2, TimeUnit.SECONDS) && proc.exitValue() == 0) {
                String formatted = new String(proc.getInputStream().readAllBytes(), StandardCharsets.UTF_8).trim();
                if (!formatted.isEmpty()) {
                    return java.util.Optional.of(formatted);
                }
            }
        } catch (Exception ignored) {
            // gofmt not installed or snippet is partial; skip gracefully
        }
        return java.util.Optional.empty();
    }

    public record ValidationResult(CarouselData data, List<String> warnings) {
    }

    public record BlockSanitizeResult(SlideBlock block, List<String> warnings) {
    }
}
