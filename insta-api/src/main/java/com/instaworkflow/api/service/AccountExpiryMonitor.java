package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AccountExpiryMonitor {

    private static final Logger log = LoggerFactory.getLogger(AccountExpiryMonitor.class);

    private final InstagramAccountRepository accountRepository;
    private final NotificationService notificationService;
    private final Duration cooldown;
    private final Clock clock;
    private final ConcurrentHashMap<String, Instant> lastAlertSentAt = new ConcurrentHashMap<>();

    @Autowired
    public AccountExpiryMonitor(
            InstagramAccountRepository accountRepository,
            NotificationService notificationService,
            @Value("${app.notifications.expiry-cooldown-hours:24}") long cooldownHours) {
        this(accountRepository, notificationService, Duration.ofHours(clampCooldownHours(cooldownHours)), Clock.systemUTC());
    }

    private static long clampCooldownHours(long cooldownHours) {
        if (cooldownHours < 1L) {
            log.warn("NOTIFICATION_EXPIRY_COOLDOWN_HOURS={} is below minimum 1 hour; clamping to 1 hour.", cooldownHours);
            return 1L;
        }
        return cooldownHours;
    }

    AccountExpiryMonitor(
            InstagramAccountRepository accountRepository,
            NotificationService notificationService,
            Duration cooldown,
            Clock clock) {
        this.accountRepository = accountRepository;
        this.notificationService = notificationService;
        this.cooldown = cooldown != null ? cooldown : Duration.ofHours(24);
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Scheduled(
            initialDelayString = "${app.notifications.expiry-initial-delay-ms:30000}",
            fixedDelayString = "${app.notifications.expiry-check-interval-ms:21600000}")
    public void checkExpiringAccounts() {
        if (notificationService == null || !notificationService.isConfigured()) {
            return;
        }
        Instant now = clock.instant();
        List<InstagramAccount> accounts = accountRepository.findAll();
        Set<String> activeKeys = new HashSet<>();

        for (InstagramAccount account : accounts) {
            InstagramAccountDerivedStatus status = InstagramAccountService.deriveStatus(account, now);
            if (status != InstagramAccountDerivedStatus.EXPIRING_SOON
                    && status != InstagramAccountDerivedStatus.EXPIRED) {
                continue;
            }
            String key = account.getId() + ":" + status.name() + ":" + account.getTokenExpiresAt();
            activeKeys.add(key);

            Instant previous = lastAlertSentAt.get(key);
            if (previous == null || !now.isBefore(previous.plus(cooldown))) {
                log.info("Sending {} token alert for Instagram account {} ({})",
                        status.name(), SecretRedactor.redact(account.getHandle()), account.getId());
                if (notificationService.notifyAccountTokenStatus(account, status)) {
                    lastAlertSentAt.put(key, now);
                }
            }
        }

        lastAlertSentAt.keySet().retainAll(activeKeys);
    }
}
