package com.instaworkflow.api.service;

import com.instaworkflow.api.dto.CarouselData;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Service
public class CodeValidationService {

    private static final Logger log = LoggerFactory.getLogger(CodeValidationService.class);

    public ValidationResult sanitizeAndValidate(CarouselData data, String pillar) {
        if (data == null) {
            return new ValidationResult(null, List.of());
        }

        List<String> warnings = new ArrayList<>();
        boolean isGo = pillar == null || pillar.toLowerCase().contains("go");

        CarouselData.Slide3 slide3 = data.slide3();
        if (slide3 != null) {
            String before = cleanAndFormat(slide3.beforeCode(), isGo, "slide3.beforeCode", warnings);
            String after = cleanAndFormat(slide3.afterCode(), isGo, "slide3.afterCode", warnings);
            slide3 = new CarouselData.Slide3(
                    slide3.headline(), before, after, slide3.takeaway(), slide3.backgroundImage());
        }

        CarouselData.Slide5 slide5 = data.slide5();
        if (slide5 != null) {
            String setup = cleanAndFormat(slide5.minimalSetup(), isGo, "slide5.minimalSetup", warnings);
            slide5 = new CarouselData.Slide5(
                    slide5.headline(), slide5.quickstart(), setup,
                    slide5.resources(), slide5.ctas(), slide5.backgroundImage());
        }

        CarouselData updated = data.toBuilder().slide3(slide3).slide5(slide5).build();
        return new ValidationResult(updated, warnings);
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
