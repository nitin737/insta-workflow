package com.instaworkflow.api.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ThreadsTextHelperTest {

    @Test
    void validateExplicitTextRejectsOver500Chars() {
        String over = "a".repeat(501);
        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> ThreadsTextHelper.validateExplicitText(over, true));
        assertTrue(ex.getMessage().contains("500"));
    }

    @Test
    void validateExplicitTextRejectsMoreThan5UniqueUrls() {
        String text = String.join(" ",
                "https://example.com/1",
                "https://example.com/2",
                "https://example.com/3",
                "https://example.com/4",
                "https://example.com/5",
                "https://example.com/6");
        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> ThreadsTextHelper.validateExplicitText(text, true));
        assertTrue(ex.getMessage().contains("5"));
    }

    @Test
    void validateExplicitTextAllowsRepeatedUrlsUpTo5Unique() {
        String text = String.join(" ",
                "https://example.com/1",
                "https://example.com/1",
                "https://example.com/2",
                "https://example.com/3",
                "https://example.com/4",
                "https://example.com/5");
        assertDoesNotThrow(() -> ThreadsTextHelper.validateExplicitText(text, true));
    }

    @Test
    void deriveFromCaptionStripsTrailingHashtagsAndTruncatesAtWordBoundary() {
        String body = "Go concurrency patterns make production services predictable and easy to reason about. ".repeat(7);
        String caption = body + " #golang #backend #systems";
        String derived = ThreadsTextHelper.deriveFromCaption(caption);

        assertTrue(derived.length() <= 500, "Derived length was " + derived.length());
        assertTrue(derived.endsWith("…"));
        assertFalse(derived.contains("#golang"));
    }

    @Test
    void resolveTextForPublishPrefersExplicitTextOverCaption() {
        String resolved = ThreadsTextHelper.resolveTextForPublish("Short Threads hook", "Longer IG caption", true);
        assertEquals("Short Threads hook", resolved);
    }
}
