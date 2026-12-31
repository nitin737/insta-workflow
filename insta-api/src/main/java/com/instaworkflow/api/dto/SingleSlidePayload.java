package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

/**
 * Non-root polymorphic wrapper so Spring AI's {@code BeanOutputConverter}
 * and Jackson preserve {@code @JsonTypeInfo(property = "type")} on {@link SlideBlock}.
 */
public record SingleSlidePayload(
        @JsonPropertyDescription("Single revised SlideBlock preserving the exact required 'type' discriminator")
        SlideBlock slide) {
}
