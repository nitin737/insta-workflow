package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

import java.util.List;

/**
 * Wrapper record for Spring AI's {@code BeanOutputConverter} generating 3 caption variants.
 */
public record CaptionVariantsPayload(
        @JsonPropertyDescription("Exactly 3 distinct caption variants covering different angles")
        List<CaptionVariant> variants) {
}
