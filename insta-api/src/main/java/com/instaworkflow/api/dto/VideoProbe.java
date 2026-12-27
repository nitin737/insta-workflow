package com.instaworkflow.api.dto;

import java.util.Locale;

public record VideoProbe(
        int width,
        int height,
        double durationSeconds,
        String videoCodec,
        String audioCodec,
        String pixFmt,
        double frameRate,
        long fileSizeBytes,
        boolean hasFastStart) {

    public static final int REQUIRED_WIDTH = 1080;
    public static final int REQUIRED_HEIGHT = 1920;
    public static final double MIN_DURATION_SECONDS = 3.0;
    public static final double MAX_DURATION_SECONDS = 60.0;
    public static final double DEFAULT_DURATION_SECONDS = 20.0;
    public static final double MIN_FPS = 23.0;
    public static final double MAX_FPS = 60.0;
    public static final long MAX_VIDEO_BYTES = 52_428_800L; // 50 MB

    public void validateCompliance(long maxBytes) {
        long effectiveMaxBytes = maxBytes > 0 ? Math.min(maxBytes, MAX_VIDEO_BYTES) : MAX_VIDEO_BYTES;
        if (width != REQUIRED_WIDTH || height != REQUIRED_HEIGHT) {
            throw new IllegalArgumentException(
                    "REEL video dimensions must be " + REQUIRED_WIDTH + "x" + REQUIRED_HEIGHT
                            + " (got " + width + "x" + height + ").");
        }
        if (videoCodec == null || !"h264".equals(videoCodec.trim().toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException(
                    "REEL video codec must be 'h264' (got '" + videoCodec + "').");
        }
        if (audioCodec == null || !"aac".equals(audioCodec.trim().toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException(
                    "REEL audio codec must be 'aac' (got '" + audioCodec + "').");
        }
        if (pixFmt == null || !"yuv420p".equals(pixFmt.trim().toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException(
                    "REEL pixel format must be 'yuv420p' (got '" + pixFmt + "').");
        }
        if (!Double.isFinite(frameRate) || frameRate < MIN_FPS || frameRate > MAX_FPS) {
            throw new IllegalArgumentException(
                    "REEL frame rate must be between " + (int) MIN_FPS + " and " + (int) MAX_FPS
                            + " fps (got " + frameRate + ").");
        }
        if (!Double.isFinite(durationSeconds)
                || durationSeconds < MIN_DURATION_SECONDS
                || durationSeconds > MAX_DURATION_SECONDS) {
            throw new IllegalArgumentException(
                    "REEL duration must be between 3 and 60 seconds (got " + durationSeconds + "s).");
        }
        if (fileSizeBytes <= 0 || fileSizeBytes > effectiveMaxBytes) {
            throw new IllegalArgumentException(
                    "REEL video file size must be between 1 and " + effectiveMaxBytes
                            + " bytes (got " + fileSizeBytes + " bytes).");
        }
        if (!hasFastStart) {
            throw new IllegalArgumentException(
                    "REEL video must have faststart (moov atom before mdat) metadata.");
        }
    }
}
