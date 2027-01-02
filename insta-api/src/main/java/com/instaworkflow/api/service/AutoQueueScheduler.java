package com.instaworkflow.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class AutoQueueScheduler {

    private static final Logger log = LoggerFactory.getLogger(AutoQueueScheduler.class);

    private final AutoQueueService autoQueueService;
    private final ThreadsAutoQueueService threadsAutoQueueService;
    private final boolean enabled;

    public AutoQueueScheduler(
            AutoQueueService autoQueueService,
            boolean enabled) {
        this(autoQueueService, null, enabled);
    }

    @Autowired
    public AutoQueueScheduler(
            AutoQueueService autoQueueService,
            ThreadsAutoQueueService threadsAutoQueueService,
            @Value("${app.auto-queue.enabled:false}") boolean enabled) {
        this.autoQueueService = autoQueueService;
        this.threadsAutoQueueService = threadsAutoQueueService;
        this.enabled = enabled;
    }

    @Scheduled(
            initialDelayString = "${app.auto-queue.initial-delay-ms:60000}",
            fixedDelayString = "${app.auto-queue.poll-interval-ms:60000}")
    public void pollDueSchedules() {
        if (!enabled) {
            return;
        }
        try {
            int reserved = autoQueueService.processDueSchedules();
            if (reserved > 0) {
                log.info("Auto-Queue scheduler reserved {} slot(s) for sequential generation", reserved);
            }
        } catch (Exception ex) {
            log.error("Auto-Queue scheduler tick failed: {}", SecretRedactor.redact(ex.getMessage()));
        }
        if (threadsAutoQueueService != null) {
            try {
                int threadsReserved = threadsAutoQueueService.processDueSchedules();
                if (threadsReserved > 0) {
                    log.info("Threads Auto-Queue scheduler reserved {} slot(s) for text generation", threadsReserved);
                }
            } catch (Exception ex) {
                log.error("Threads Auto-Queue scheduler tick failed: {}", SecretRedactor.redact(ex.getMessage()));
            }
        }
    }
}
