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
                if (block instanceof SlideBlock.CodeDiffSlide diff) {
                    boolean blockIsGo = resolveIsGo(diff.language(), isGo);
                    String before = cleanAndFormat(diff.beforeCode(), blockIsGo, "slides[" + i + "].beforeCode", warnings);
                    String after = cleanAndFormat(diff.afterCode(), blockIsGo, "slides[" + i + "].afterCode", warnings);
                    sanitizedSlides.add(new SlideBlock.CodeDiffSlide(
                            diff.headline(), before, after, diff.takeaway(), diff.language(), diff.backgroundImage()));
                } else if (block instanceof SlideBlock.QuickstartCtaSlide cta) {
                    boolean blockIsGo = resolveIsGo(cta.language(), isGo);
                    String setup = cleanAndFormat(cta.minimalSetup(), blockIsGo, "slides[" + i + "].minimalSetup", warnings);
                    sanitizedSlides.add(new SlideBlock.QuickstartCtaSlide(
                            cta.headline(), cta.quickstart(), setup, cta.language(),
                            cta.resources(), cta.ctas(), cta.backgroundImage()));
                } else {
                    sanitizedSlides.add(block);
                }
            }
        }

        CarouselData updated = data.toBuilder()
                .slide3(slide3)
                .slide5(slide5)
                .slides(sanitizedSlides)
                .build();
        return new ValidationResult(updated, warnings);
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
}
