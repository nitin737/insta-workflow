package com.instaworkflow.api.service;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AccountExpiryMonitorTests {

    @Test
    void skipsWhenWebhookUnconfigured() {
        InstagramAccountRepository repo = mock(InstagramAccountRepository.class);
        NotificationService notifier = mock(NotificationService.class);
        when(notifier.isConfigured()).thenReturn(false);

        AccountExpiryMonitor monitor = new AccountExpiryMonitor(
                repo, notifier, Duration.ofHours(24),
                Clock.fixed(Instant.parse("2026-12-30T00:00:00Z"), ZoneOffset.UTC));
        monitor.checkExpiringAccounts();

        verify(repo, never()).findAll();
        verify(notifier, never()).notifyAccountTokenStatus(any(), any());
    }

    @Test
    void alertsOnceWithinCooldownAndTransitionsAndPrunesAndRetriesAfterFailure() {
        Instant t0 = Instant.parse("2026-12-30T00:00:00Z");
        MutableClock clock = new MutableClock(t0);

        InstagramAccount expiring = account("@expiring", t0.plus(Duration.ofDays(3)), InstagramAccountStoredStatus.ACTIVE, "enc");
        InstagramAccount expired = account("@expired", t0.minus(Duration.ofHours(1)), InstagramAccountStoredStatus.ACTIVE, "enc");
        InstagramAccount active = account("@active", t0.plus(Duration.ofDays(30)), InstagramAccountStoredStatus.ACTIVE, "enc");
        InstagramAccount disconnected = account("@off", t0.minus(Duration.ofDays(1)), InstagramAccountStoredStatus.DISCONNECTED, null);

        InstagramAccountRepository repo = mock(InstagramAccountRepository.class);
        when(repo.findAll()).thenReturn(List.of(expiring, expired, active, disconnected));

        NotificationService notifier = mock(NotificationService.class);
        when(notifier.isConfigured()).thenReturn(true);
        // Fail first call for expiring so cooldown MUST NOT be stamped
        when(notifier.notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRING_SOON))
                .thenReturn(false, true);
        when(notifier.notifyAccountTokenStatus(expired, InstagramAccountDerivedStatus.EXPIRED))
                .thenReturn(true);
        when(notifier.notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRED))
                .thenReturn(true);

        AccountExpiryMonitor monitor = new AccountExpiryMonitor(repo, notifier, Duration.ofHours(24), clock);

        // First tick: expiring fails delivery (returns false), expired succeeds (returns true)
        monitor.checkExpiringAccounts();
        verify(notifier, times(1)).notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRING_SOON);
        verify(notifier, times(1)).notifyAccountTokenStatus(expired, InstagramAccountDerivedStatus.EXPIRED);
        verify(notifier, never()).notifyAccountTokenStatus(active, InstagramAccountDerivedStatus.ACTIVE);
        verify(notifier, never()).notifyAccountTokenStatus(disconnected, InstagramAccountDerivedStatus.DISCONNECTED);

        // Next tick inside cooldown: expiring retries and succeeds; expired stays suppressed
        clock.setInstant(t0.plus(Duration.ofHours(1)));
        monitor.checkExpiringAccounts();
        verify(notifier, times(2)).notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRING_SOON);
        verify(notifier, times(1)).notifyAccountTokenStatus(expired, InstagramAccountDerivedStatus.EXPIRED);

        // Same account transitions EXPIRING_SOON -> EXPIRED with unchanged tokenExpiresAt inside cooldown: alerts immediately
        clock.setInstant(expiring.getTokenExpiresAt().plus(Duration.ofMinutes(1)));
        AccountExpiryMonitor freshTransition = new AccountExpiryMonitor(repo, notifier, Duration.ofHours(24), clock);
        freshTransition.checkExpiringAccounts();
        verify(notifier, times(1)).notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRED);

        // Account becomes ACTIVE -> key pruned; if same expiry re-appears as EXPIRING_SOON it alerts again
        Instant sameExpiry = t0.plus(Duration.ofDays(3));
        MutableClock pruneClock = new MutableClock(t0);
        InstagramAccount cycle = account("@cycle", sameExpiry, InstagramAccountStoredStatus.ACTIVE, "enc");
        InstagramAccountRepository cycleRepo = mock(InstagramAccountRepository.class);
        when(cycleRepo.findAll()).thenReturn(List.of(cycle));
        NotificationService cycleNotifier = mock(NotificationService.class);
        when(cycleNotifier.isConfigured()).thenReturn(true);
        when(cycleNotifier.notifyAccountTokenStatus(any(), any())).thenReturn(true);

        AccountExpiryMonitor pruneMonitor = new AccountExpiryMonitor(cycleRepo, cycleNotifier, Duration.ofHours(24), pruneClock);
        pruneMonitor.checkExpiringAccounts();
        verify(cycleNotifier, times(1)).notifyAccountTokenStatus(cycle, InstagramAccountDerivedStatus.EXPIRING_SOON);

        cycle.setStatus(InstagramAccountStoredStatus.DISCONNECTED);
        pruneMonitor.checkExpiringAccounts();

        cycle.setStatus(InstagramAccountStoredStatus.ACTIVE);
        pruneMonitor.checkExpiringAccounts();
        verify(cycleNotifier, times(2)).notifyAccountTokenStatus(cycle, InstagramAccountDerivedStatus.EXPIRING_SOON);
    }

    @Test
    void redactsSecretPlacedInAccountHandleInLogs() {
        String secret = "EAAGm0PX4ZCps1234567890abcdef";
        Instant t0 = Instant.parse("2026-12-30T00:00:00Z");
        InstagramAccount acct = account("@bad_" + secret, t0.minus(Duration.ofHours(1)), InstagramAccountStoredStatus.ACTIVE, "enc");

        InstagramAccountRepository repo = mock(InstagramAccountRepository.class);
        when(repo.findAll()).thenReturn(List.of(acct));
        NotificationService notifier = mock(NotificationService.class);
        when(notifier.isConfigured()).thenReturn(true);
        when(notifier.notifyAccountTokenStatus(any(), any())).thenReturn(true);

        Logger logger = (Logger) LoggerFactory.getLogger(AccountExpiryMonitor.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            new AccountExpiryMonitor(repo, notifier, Duration.ofHours(24), Clock.fixed(t0, ZoneOffset.UTC))
                    .checkExpiringAccounts();
            assertThat(appender.list).isNotEmpty();
            String logged = appender.list.get(0).getFormattedMessage();
            assertThat(logged).contains("[REDACTED]").doesNotContain(secret);
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void warnsWhenCooldownHoursBelowMinimumIsClamped() {
        InstagramAccountRepository repo = mock(InstagramAccountRepository.class);
        NotificationService notifier = mock(NotificationService.class);
        Logger logger = (Logger) LoggerFactory.getLogger(AccountExpiryMonitor.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            new AccountExpiryMonitor(repo, notifier, 0L);
            assertThat(appender.list).anyMatch(e -> e.getFormattedMessage().contains("clamping to 1 hour"));
        } finally {
            logger.detachAppender(appender);
        }
    }

    private static InstagramAccount account(String handle, Instant expiresAt, InstagramAccountStoredStatus status, String token) {
        InstagramAccount a = new InstagramAccount();
        a.setId(UUID.randomUUID());
        a.setHandle(handle);
        a.setTokenExpiresAt(expiresAt);
        a.setStatus(status);
        a.setEncryptedAccessToken(token);
        return a;
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        MutableClock(Instant initial) {
            this.current = initial;
        }

        void setInstant(Instant instant) {
            this.current = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
