package com.instaworkflow.api.dto;

import java.util.List;

/**
 * Response body for {@code POST /api/v1/carousels/slide-revisions}.
 */
public record SlideRevisionResponse(SlideBlock slide, List<String> warnings) {
}
