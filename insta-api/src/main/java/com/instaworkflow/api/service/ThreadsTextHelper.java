package com.instaworkflow.api.service;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Validates and derives Threads post text enforcing Meta's 500-character
 * and max 5 unique URL constraints.
 */
public final class ThreadsTextHelper {

    public static final int MAX_TEXT_LENGTH = 500;
    public static final int MAX_UNIQUE_URLS = 5;

    private static final Pattern URL_PATTERN = Pattern.compile("https?://[^\\s<>\"')]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRAILING_HASHTAGS_PATTERN = Pattern.compile("(\\s+#[A-Za-z0-9_]+)+\\s*$");

    private ThreadsTextHelper() {}

    /**
     * Strictly validates explicitly supplied Threads text.
     */
    public static void validateExplicitText(String text, boolean requireNonBlank) {
        if (text == null || text.isBlank()) {
            if (requireNonBlank) {
                throw new IllegalArgumentException("Threads post text must not be blank.");
            }
            return;
        }
        String trimmed = text.trim();
        if (trimmed.length() > MAX_TEXT_LENGTH) {
            throw new IllegalArgumentException(
                    "Threads post text exceeds " + MAX_TEXT_LENGTH + " characters (got " + trimmed.length() + ").");
        }
        int urlCount = countUniqueUrls(trimmed);
        if (urlCount > MAX_UNIQUE_URLS) {
            throw new IllegalArgumentException(
                    "Threads post text cannot contain more than " + MAX_UNIQUE_URLS
                            + " unique URLs (got " + urlCount + ").");
        }
    }

    /**
     * Resolves text for a job: uses explicit {@code threadsText} verbatim (strictly validated),
     * or derives a clean <= 500-character summary from {@code job.caption} on a word boundary.
     */
    public static String resolveTextForPublish(String explicitThreadsText, String fallbackCaption, boolean requireNonBlank) {
        if (explicitThreadsText != null && !explicitThreadsText.isBlank()) {
            String trimmed = explicitThreadsText.trim();
            validateExplicitText(trimmed, requireNonBlank);
            return trimmed;
        }
        if (fallbackCaption == null || fallbackCaption.isBlank()) {
            if (requireNonBlank) {
                throw new IllegalArgumentException("Threads post text must not be blank.");
            }
            return "";
        }
        String derived = deriveFromCaption(fallbackCaption);
        validateExplicitText(derived, requireNonBlank);
        return derived;
    }

    public static String deriveFromCaption(String caption) {
        if (caption == null || caption.isBlank()) {
            return "";
        }
        String candidate = caption.trim();
        if (candidate.length() > MAX_TEXT_LENGTH) {
            String withoutTrailingTags = TRAILING_HASHTAGS_PATTERN.matcher(candidate).replaceFirst("").trim();
            if (!withoutTrailingTags.isEmpty()) {
                candidate = withoutTrailingTags;
            }
        }
        if (candidate.length() <= MAX_TEXT_LENGTH) {
            return candidate;
        }
        int maxContentLen = MAX_TEXT_LENGTH - 1; // reserve 1 char for ellipsis
        int cut = candidate.lastIndexOf(' ', maxContentLen);
        if (cut <= 0) {
            cut = maxContentLen;
        }
        return candidate.substring(0, cut).trim() + "…";
    }

    public static int countUniqueUrls(String text) {
        if (text == null || text.isBlank()) {
            return 0;
        }
        Set<String> urls = new LinkedHashSet<>();
        Matcher matcher = URL_PATTERN.matcher(text);
        while (matcher.find()) {
            String url = matcher.group().replaceAll("[.,;:!?]+$", "");
            if (!url.isEmpty()) {
                urls.add(url.toLowerCase());
            }
        }
        return urls.size();
    }
}
