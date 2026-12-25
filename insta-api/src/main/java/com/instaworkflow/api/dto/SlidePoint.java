package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

public record SlidePoint(
        @JsonPropertyDescription("Short title for the point") String title,
        @JsonPropertyDescription("Short description explaining the point") String desc) {
}
