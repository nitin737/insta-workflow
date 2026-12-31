package com.instaworkflow.api.dto;

import java.util.List;

/**
 * Response body for {@code POST /api/v1/carousels/caption-variants}.
 */
public record CaptionVariantsResponse(List<CaptionVariant> variants) {
}
