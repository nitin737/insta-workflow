package com.instaworkflow.api;

import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.service.NotificationService;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AccountExpiryMonitorTests {

    @Test
    void skipsWhenWebhookUnconfigured() throws Exception {
        InstagramAccountRepository repo = mock(InstagramAccountRepository.class);
        NotificationService notifier = mock(NotificationService.class);
        when(notifier.isConfigured()).thenReturn(false);

        Object monitor = newMonitor(repo, notifier, Duration.ofHours(24), Clock.fixed(Instant.parse("2026-12-30T00:00:00Z"), ZoneOffset.UTC));
        invokeCheck(monitor);

        verify(repo, never()).findAll();
        verify(notifier, never()).notifyAccountTokenStatus(any(), any());
    }

    @Test
    void alertsOnceWithinCooldownAndResendsAfterRotationOrCooldown() throws Exception {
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

        Object monitor = newMonitor(repo, notifier, Duration.ofHours(24), clock);

        // First scan sends EXPIRING_SOON and EXPIRED only
        invokeCheck(monitor);
        verify(notifier, times(1)).notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRING_SOON);
        verify(notifier, times(1)).notifyAccountTokenStatus(expired, InstagramAccountDerivedStatus.EXPIRED);
        verify(notifier, never()).notifyAccountTokenStatus(active, InstagramAccountDerivedStatus.ACTIVE);
        verify(notifier, never()).notifyAccountTokenStatus(disconnected, InstagramAccountDerivedStatus.DISCONNECTED);

        // Inside cooldown: no duplicates
        clock.setInstant(t0.plus(Duration.ofHours(6)));
        invokeCheck(monitor);
        verify(notifier, times(1)).notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRING_SOON);
        verify(notifier, times(1)).notifyAccountTokenStatus(expired, InstagramAccountDerivedStatus.EXPIRED);

        // Token rotated to a new expiring date: alerts immediately
        expiring.setTokenExpiresAt(t0.plus(Duration.ofDays(5)));
        invokeCheck(monitor);
        verify(notifier, times(2)).notifyAccountTokenStatus(expiring, InstagramAccountDerivedStatus.EXPIRING_SOON);

        // After cooldown elapses: expired alerts again
        clock.setInstant(t0.plus(Duration.ofHours(25)));
        invokeCheck(monitor);
        verify(notifier, times(2)).notifyAccountTokenStatus(expired, InstagramAccountDerivedStatus.EXPIRED);
    }

    private static Object newMonitor(InstagramAccountRepository repo, NotificationService notifier, Duration cooldown, Clock clock)
            throws Exception {
        Class<?> cls = Class.forName("com.instaworkflow.api.service.AccountExpiryMonitor");
        Constructor<?> ctor = cls.getDeclaredConstructor(
                InstagramAccountRepository.class, NotificationService.class, Duration.class, Clock.class);
        ctor.setAccessible(true);
        return ctor.newInstance(repo, notifier, cooldown, clock);
    }

    private static void invokeCheck(Object monitor) throws Exception {
        Method method = monitor.getClass().getMethod("checkExpiringAccounts");
        method.invoke(monitor);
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
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
