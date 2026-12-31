package com.instaworkflow.api.util;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;

/**
 * Shared strict ISO-8601 timestamp parsing helpers for {@code insta-api}.
 * <p>
 * Canonical contract:
 * <ul>
 *   <li>Instant inputs ({@code scheduledAt}, {@code targetDate}, {@code tokenExpiresAt},
 *       {@code createdAt}, {@code updatedAt}) require an explicit timezone offset
 *       ({@code Z} or {@code ±HH:mm}) and normalize to UTC {@link Instant}.</li>
 *   <li>Range query bounds ({@code from}, {@code to}) accept either an explicit offset
 *       ISO-8601 instant or an ISO date ({@code YYYY-MM-DD}) resolved in the caller's
 *       {@link ZoneId} (defaulting to UTC).</li>
 * </ul>
 */
public final class TimestampParser {

    private TimestampParser() {
    }

    public static Instant parseOptionalInstant(String raw, String fieldName) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return parseRequiredInstant(raw, fieldName);
    }

    public static Instant parseRequiredInstant(String raw, String fieldName) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException(
                    "Invalid '" + fieldName + "' timestamp. Use ISO-8601 with timezone offset "
                            + "(e.g., 2026-12-31T09:00:00+05:30 or 2026-12-31T03:30:00Z).");
        }
        String trimmed = raw.trim();
        try {
            return OffsetDateTime.parse(trimmed).toInstant();
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Invalid '" + fieldName + "' timestamp '" + trimmed
                            + "'. Use ISO-8601 with timezone offset "
                            + "(e.g., 2026-12-31T09:00:00+05:30 or 2026-12-31T03:30:00Z).",
                    ex);
        }
    }

    public static Instant parseRangeBound(String raw, String paramName, ZoneId dateZone) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException(
                    "Invalid '" + paramName + "' timestamp. Use ISO date (YYYY-MM-DD) "
                            + "or ISO-8601 datetime with timezone offset (e.g., 2026-12-31T03:30:00Z).");
        }
        String trimmed = raw.trim();
        ZoneId effectiveZone = dateZone != null ? dateZone : ZoneId.of("UTC");
        try {
            return LocalDate.parse(trimmed).atStartOfDay(effectiveZone).toInstant();
        } catch (DateTimeParseException ignored) {
            // Try offset datetime format below
        }
        try {
            return OffsetDateTime.parse(trimmed).toInstant();
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Invalid '" + paramName + "' timestamp '" + trimmed
                            + "'. Use ISO date (YYYY-MM-DD) or ISO-8601 datetime with timezone offset "
                            + "(e.g., 2026-12-31T03:30:00Z).",
                    ex);
        }
    }

    public static ZoneId parseZoneIdOrUtc(String rawZone) {
        if (rawZone == null || rawZone.isBlank()) {
            return ZoneId.of("UTC");
        }
        String trimmed = rawZone.trim();
        try {
            return ZoneId.of(trimmed);
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException(
                    "Invalid 'tz' timezone '" + trimmed + "'. Use a valid IANA timezone id (e.g., UTC, Asia/Kolkata).",
                    ex);
        }
    }
}
