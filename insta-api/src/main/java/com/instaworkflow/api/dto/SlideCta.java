package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

public record SlideCta(
        @JsonPropertyDescription("Emoji icon, e.g. \uD83D\uDCBE") String icon,
        @JsonPropertyDescription("Text for the call-to-action") String text) {
}
