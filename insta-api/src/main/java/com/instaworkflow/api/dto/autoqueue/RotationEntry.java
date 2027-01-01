package com.instaworkflow.api.dto.autoqueue;

public record RotationEntry(
        String pillar,
        String tone,
        String deckFormat,
        Integer slideCount) {
}
