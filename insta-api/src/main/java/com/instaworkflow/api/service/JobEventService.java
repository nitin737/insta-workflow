package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.JobStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class JobEventService {

    private static final Logger log = LoggerFactory.getLogger(JobEventService.class);
    private final ConcurrentHashMap<UUID, List<SseEmitter>> emitters = new ConcurrentHashMap<>();

    public SseEmitter subscribe(UUID jobId, JobStatus currentStatus) {
        SseEmitter emitter = new SseEmitter(0L);
        emitters.computeIfAbsent(jobId, id -> new CopyOnWriteArrayList<>()).add(emitter);

        emitter.onCompletion(() -> remove(jobId, emitter));
        emitter.onTimeout(() -> remove(jobId, emitter));
        emitter.onError(e -> remove(jobId, emitter));

        sendToEmitter(jobId, emitter, currentStatus, "Subscribed to job events");
        return emitter;
    }

    public void publish(UUID jobId, JobStatus status, String message) {
        List<SseEmitter> jobEmitters = emitters.get(jobId);
        if (jobEmitters == null || jobEmitters.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : jobEmitters) {
            sendToEmitter(jobId, emitter, status, message);
        }
        if (status == JobStatus.COMPLETED
                || status == JobStatus.FAILED
                || status == JobStatus.PUBLISHED
                || status == JobStatus.PUBLISH_FAILED) {
            jobEmitters.forEach(SseEmitter::complete);
            emitters.remove(jobId);
        }
    }

    public void publishDeleted(UUID jobId) {
        List<SseEmitter> jobEmitters = emitters.remove(jobId);
        if (jobEmitters == null || jobEmitters.isEmpty()) {
            return;
        }
        Map<String, String> payload = Map.of(
                "jobId", jobId.toString(),
                "timestamp", Instant.now().toString());
        for (SseEmitter emitter : jobEmitters) {
            try {
                emitter.send(SseEmitter.event().name("deleted").data(payload));
            } catch (IOException e) {
                log.debug("Ignoring closed SSE emitter during delete event for job {}", jobId);
            }
            try {
                emitter.complete();
            } catch (Exception e) {
                log.debug("Ignoring SSE complete error during delete event for job {}", jobId);
            }
        }
    }

    private void sendToEmitter(UUID jobId, SseEmitter emitter, JobStatus status, String message) {
        String safeMessage = message != null ? SecretRedactor.redact(message) : "";
        try {
            emitter.send(SseEmitter.event()
                    .name("status")
                    .data(Map.of(
                            "jobId", jobId.toString(),
                            "status", status.name(),
                            "message", safeMessage,
                            "timestamp", Instant.now().toString())));
        } catch (IOException e) {
            log.debug("Removing closed SSE emitter for job {}", jobId);
            remove(jobId, emitter);
        }
    }

    private void remove(UUID jobId, SseEmitter emitter) {
        List<SseEmitter> list = emitters.get(jobId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emitters.remove(jobId);
            }
        }
    }
}
