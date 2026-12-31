package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

import java.util.List;

/**
 * Single hook, caption, and hashtag variant generated for a carousel deck.
 */
public record CaptionVariant(
        @JsonPropertyDescription("Distinct angle label, e.g. 'Bold Claim', 'Practical Breakdown', or 'Contrarian Lesson'")
        String angle,
        @JsonPropertyDescription("Punchy scroll-stopping opening hook line")
        String hook,
        @JsonPropertyDescription("Instagram caption body including the hook and a comment prompt (<= 2200 chars)")
        String caption,
        @JsonPropertyDescription("5 to 8 relevant technical hashtags without the # prefix")
        List<String> hashtags) {
}
