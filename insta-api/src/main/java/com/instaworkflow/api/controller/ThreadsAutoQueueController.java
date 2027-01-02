package com.instaworkflow.api.controller;

import com.instaworkflow.api.dto.autoqueue.InventedTopicItem;
import com.instaworkflow.api.dto.autoqueue.ToggleScheduleRequest;
import com.instaworkflow.api.dto.threadsautoqueue.CreateThreadsTopicsRequest;
import com.instaworkflow.api.dto.threadsautoqueue.InventThreadsTopicsRequest;
import com.instaworkflow.api.dto.threadsautoqueue.PatchThreadsTopicRequest;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueScheduleResponse;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueSlotResponse;
import com.instaworkflow.api.dto.threadsautoqueue.ThreadsAutoQueueTopicResponse;
import com.instaworkflow.api.dto.threadsautoqueue.UpsertThreadsScheduleRequest;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.ThreadsAutoQueueService;
import com.instaworkflow.api.util.TimestampParser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/threads-auto-queue")
public class ThreadsAutoQueueController {

    private final ThreadsAutoQueueService threadsAutoQueueService;

    public ThreadsAutoQueueController(ThreadsAutoQueueService threadsAutoQueueService) {
        this.threadsAutoQueueService = threadsAutoQueueService;
    }

    @GetMapping("/schedules")
    public ResponseEntity<List<ThreadsAutoQueueScheduleResponse>> listSchedules() {
        return ResponseEntity.ok(threadsAutoQueueService.listSchedules());
    }

    @PutMapping("/schedules/{threadsAccountId}")
    public ResponseEntity<?> upsertSchedule(
            @PathVariable UUID threadsAccountId,
            @RequestBody UpsertThreadsScheduleRequest request) {
        try {
            return ResponseEntity.ok(threadsAutoQueueService.upsertSchedule(threadsAccountId, request));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @PatchMapping("/schedules/{threadsAccountId}/enabled")
    public ResponseEntity<?> toggleSchedule(
            @PathVariable UUID threadsAccountId,
            @RequestBody ToggleScheduleRequest request) {
        try {
            return ResponseEntity.ok(threadsAutoQueueService.setScheduleEnabled(
                    threadsAccountId, request != null ? request.enabled() : null));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @PostMapping("/schedules/{threadsAccountId}/trigger-next")
    public ResponseEntity<?> triggerNext(
            @PathVariable UUID threadsAccountId,
            @RequestParam(required = false) String date) {
        try {
            LocalDate targetDate = null;
            if (date != null && !date.isBlank()) {
                try {
                    targetDate = LocalDate.parse(date.trim());
                } catch (DateTimeParseException ex) {
                    return ResponseEntity.badRequest()
                            .body(Map.of("error", "Invalid 'date' value '" + date.trim() + "'. Expected YYYY-MM-DD."));
                }
            }
            List<ThreadsAutoQueueSlotResponse> slots =
                    threadsAutoQueueService.triggerScheduleForDate(threadsAccountId, targetDate);
            return ResponseEntity.status(HttpStatus.ACCEPTED).body(slots);
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @GetMapping("/slots")
    public ResponseEntity<?> listSlots(
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(required = false) String tz,
            @RequestParam(required = false) UUID threadsAccountId) {
        try {
            ZoneId zone = TimestampParser.parseZoneIdOrUtc(
                    tz != null && !tz.isBlank() ? tz : ThreadsAutoQueueService.DEFAULT_TIMEZONE);
            Instant fromInstant;
            Instant toInstant;
            if (from != null && !from.isBlank() && to != null && !to.isBlank()) {
                fromInstant = TimestampParser.parseRangeBound(from, "from", zone);
                toInstant = TimestampParser.parseRangeBound(to, "to", zone);
            } else if ((from != null && !from.isBlank()) || (to != null && !to.isBlank())) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Both 'from' and 'to' query parameters are required when filtering by date range."));
            } else {
                LocalDate today = LocalDate.now(zone);
                fromInstant = today.minusDays(3).atStartOfDay(zone).toInstant();
                toInstant = today.plusDays(7).atStartOfDay(zone).toInstant();
            }
            if (!fromInstant.isBefore(toInstant)) {
                return ResponseEntity.badRequest().body(Map.of("error", "'from' must be strictly before 'to'."));
            }
            return ResponseEntity.ok(threadsAutoQueueService.listSlots(fromInstant, toInstant, threadsAccountId));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @PostMapping("/slots/{slotId}/skip")
    public ResponseEntity<?> skipSlot(@PathVariable UUID slotId) {
        try {
            return ResponseEntity.ok(threadsAutoQueueService.skipSlot(slotId));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(errorBody(ex));
        }
    }

    @PostMapping("/slots/{slotId}/regenerate")
    public ResponseEntity<?> regenerateSlot(@PathVariable UUID slotId) {
        try {
            return ResponseEntity.status(HttpStatus.ACCEPTED).body(threadsAutoQueueService.regenerateSlot(slotId));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(errorBody(ex));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @PostMapping("/slots/{slotId}/invent-and-generate")
    public ResponseEntity<?> inventAndGenerateSlot(@PathVariable UUID slotId) {
        try {
            return ResponseEntity.status(HttpStatus.ACCEPTED)
                    .body(threadsAutoQueueService.inventAndGenerateForSlot(slotId));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(errorBody(ex));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @GetMapping("/topics")
    public ResponseEntity<?> listTopics(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String postStyle,
            @RequestParam(required = false) UUID threadsAccountId) {
        try {
            return ResponseEntity.ok(threadsAutoQueueService.listTopics(status, postStyle, threadsAccountId));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @PostMapping("/topics")
    public ResponseEntity<?> createTopics(@RequestBody CreateThreadsTopicsRequest request) {
        try {
            List<ThreadsAutoQueueTopicResponse> created = threadsAutoQueueService.createTopics(request);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @PostMapping("/topics/invent")
    public ResponseEntity<?> inventTopics(@RequestBody InventThreadsTopicsRequest request) {
        try {
            List<InventedTopicItem> invented = threadsAutoQueueService.inventTopics(request);
            return ResponseEntity.ok(invented);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(errorBody(ex));
        }
    }

    @PatchMapping("/topics/{topicId}")
    public ResponseEntity<?> patchTopic(
            @PathVariable UUID topicId,
            @RequestBody PatchThreadsTopicRequest request) {
        try {
            return ResponseEntity.ok(threadsAutoQueueService.patchTopic(topicId, request));
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(errorBody(ex));
        }
    }

    @DeleteMapping("/topics/{topicId}")
    public ResponseEntity<?> deleteTopic(@PathVariable UUID topicId) {
        try {
            threadsAutoQueueService.deleteTopic(topicId);
            return ResponseEntity.noContent().build();
        } catch (NoSuchElementException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorBody(ex));
        }
    }

    private static Map<String, String> errorBody(RuntimeException ex) {
        String message = ex.getMessage() != null && !ex.getMessage().isBlank()
                ? SecretRedactor.redact(ex.getMessage())
                : ex.getClass().getSimpleName();
        return Map.of("error", message);
    }
}
