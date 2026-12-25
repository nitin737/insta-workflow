package com.instaworkflow.api.dto;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

public record SlideResource(
        @JsonPropertyDescription("Label for the resource, e.g. Read the Docs") String label,
        @JsonPropertyDescription("URL for the resource") String url) {
}
