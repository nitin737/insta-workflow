package com.instaworkflow.api.dto;

public record AudioTrack(
        String id,
        String label,
        String mood,
        double durationSeconds,
        String license) {
}
