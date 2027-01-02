package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.instaworkflow.api.dto.CreateThreadsAccountRequest;
import com.instaworkflow.api.dto.ThreadsAccountResponse;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.repository.AutoQueueScheduleRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueScheduleRepository;
import com.instaworkflow.api.repository.ThreadsAutoQueueTopicRepository;
import com.instaworkflow.api.util.TimestampParser;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class ThreadsAccountService {

    public static final long DEFAULT_TENANT_ID = 1L;
    private static final int MAX_SHORT_LENGTH = 128;
    private static final int MAX_DISPLAY_NAME_LENGTH = 255;
    private static final Duration EXPIRING_SOON_WINDOW = Duration.ofDays(7);

    private final ThreadsAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final JobRepository jobRepository;
    private final ThreadsAutoQueueScheduleRepository scheduleRepository;
    private final ThreadsAutoQueueTopicRepository topicRepository;
    private final AutoQueueScheduleRepository autoQueueScheduleRepository;
    private final ThreadsTokenCryptoService cryptoService;
    private final Clock clock;

    @Autowired
    public ThreadsAccountService(
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsAutoQueueScheduleRepository scheduleRepository,
            ThreadsAutoQueueTopicRepository topicRepository,
            AutoQueueScheduleRepository autoQueueScheduleRepository,
            ThreadsTokenCryptoService cryptoService) {
        this(
                accountRepository,
                brandKitRepository,
                jobRepository,
                scheduleRepository,
                topicRepository,
                autoQueueScheduleRepository,
                cryptoService,
                Clock.systemUTC());
    }

    public ThreadsAccountService(
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsTokenCryptoService cryptoService,
            Clock clock) {
        this(accountRepository, brandKitRepository, jobRepository, null, null, null, cryptoService, clock);
    }

    public ThreadsAccountService(
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsAutoQueueScheduleRepository scheduleRepository,
            ThreadsAutoQueueTopicRepository topicRepository,
            ThreadsTokenCryptoService cryptoService,
            Clock clock) {
        this(
                accountRepository,
                brandKitRepository,
                jobRepository,
                scheduleRepository,
                topicRepository,
                null,
                cryptoService,
                clock);
    }

    public ThreadsAccountService(
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            ThreadsAutoQueueScheduleRepository scheduleRepository,
            ThreadsAutoQueueTopicRepository topicRepository,
            AutoQueueScheduleRepository autoQueueScheduleRepository,
            ThreadsTokenCryptoService cryptoService,
            Clock clock) {
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.jobRepository = jobRepository;
        this.scheduleRepository = scheduleRepository;
        this.topicRepository = topicRepository;
        this.autoQueueScheduleRepository = autoQueueScheduleRepository;
        this.cryptoService = cryptoService;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Transactional(readOnly = true)
    public List<ThreadsAccountResponse> listAccounts() {
        Instant now = Instant.now(clock);
        return accountRepository.findByTenantIdOrderByHandleAsc(DEFAULT_TENANT_ID)
                .stream()
                .map(account -> toResponse(account, now))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<ThreadsAccountResponse> getAccount(UUID id) {
        Instant now = Instant.now(clock);
        return accountRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .map(account -> toResponse(account, now));
    }

    @Transactional
    public ThreadsAccountResponse createAccount(CreateThreadsAccountRequest request) {
        if (request == null) {
            throw new BadRequestException("Request body is required.");
        }
        String threadsUserId = requireNonBlankMax(request.threadsUserId(), "threadsUserId", MAX_SHORT_LENGTH);
        String handle = requireNonBlankMax(request.handle(), "handle", MAX_SHORT_LENGTH);
        String displayName = normalizeOptionalMax(request.displayName(), "displayName", MAX_DISPLAY_NAME_LENGTH);
        if (request.accessToken() == null || request.accessToken().isBlank()) {
            throw new BadRequestException("'accessToken' is required.");
        }
        Instant tokenExpiresAt = parseOptionalInstant(request.tokenExpiresAt(), "tokenExpiresAt");

        if (accountRepository.existsByTenantIdAndThreadsUserId(DEFAULT_TENANT_ID, threadsUserId)) {
            throw new ConflictException("A Threads account with threadsUserId '" + threadsUserId + "' already exists.");
        }

        UUID id = UUID.randomUUID();
        String encryptedToken = cryptoService.encrypt(request.accessToken(), DEFAULT_TENANT_ID, id);

        Instant now = Instant.now(clock);
        ThreadsAccount entity = new ThreadsAccount();
        entity.setId(id);
        entity.setTenantId(DEFAULT_TENANT_ID);
        entity.setThreadsUserId(threadsUserId);
        entity.setHandle(handle);
        entity.setDisplayName(displayName);
        entity.setEncryptedAccessToken(encryptedToken);
        entity.setTokenExpiresAt(tokenExpiresAt);
        entity.setTokenUpdatedAt(now);
        entity.setStatus(InstagramAccountStoredStatus.ACTIVE);
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);

        try {
            ThreadsAccount saved = accountRepository.saveAndFlush(entity);
            return toResponse(saved, now);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("A Threads account with threadsUserId '" + threadsUserId + "' already exists.");
        }
    }

    @Transactional
    public ThreadsAccountResponse patchAccount(UUID id, JsonNode root) {
        if (root == null || !root.isObject()) {
            throw new BadRequestException("Request body must be a JSON object.");
        }

        ThreadsAccount entity = accountRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NotFoundException("Threads account '" + id + "' was not found."));

        boolean hasHandle = root.has("handle");
        String newHandle = null;
        if (hasHandle) {
            JsonNode node = root.get("handle");
            if (node.isNull() || !node.isTextual()) {
                throw new BadRequestException("'handle' must be a non-blank string.");
            }
            newHandle = requireNonBlankMax(node.asText(), "handle", MAX_SHORT_LENGTH);
        }

        boolean hasDisplayName = root.has("displayName");
        String newDisplayName = null;
        if (hasDisplayName) {
            JsonNode node = root.get("displayName");
            if (node.isNull()) {
                newDisplayName = null;
            } else if (!node.isTextual()) {
                throw new BadRequestException("'displayName' must be a string or null.");
            } else {
                newDisplayName = normalizeOptionalMax(node.asText(), "displayName", MAX_DISPLAY_NAME_LENGTH);
            }
        }

        boolean hasTokenExpiresAt = root.has("tokenExpiresAt");
        Instant newTokenExpiresAt = null;
        if (hasTokenExpiresAt) {
            JsonNode node = root.get("tokenExpiresAt");
            if (node.isNull()) {
                newTokenExpiresAt = null;
            } else if (!node.isTextual()) {
                throw new BadRequestException("'tokenExpiresAt' must be an ISO-8601 instant string or null.");
            } else {
                newTokenExpiresAt = parseRequiredInstant(node.asText(), "tokenExpiresAt");
            }
        }

        boolean hasAccessToken = root.has("accessToken");
        String newAccessToken = null;
        if (hasAccessToken) {
            JsonNode node = root.get("accessToken");
            if (node.isNull() || !node.isTextual() || node.asText().isBlank()) {
                throw new BadRequestException("'accessToken' must be a non-blank string.");
            }
            newAccessToken = node.asText();
        }

        boolean hasDisconnected = root.has("disconnected");
        Boolean disconnected = null;
        if (hasDisconnected) {
            JsonNode node = root.get("disconnected");
            if (!node.isBoolean()) {
                throw new BadRequestException("'disconnected' must be a boolean.");
            }
            disconnected = node.asBoolean();
        }

        if (Boolean.TRUE.equals(disconnected) && newAccessToken != null) {
            throw new BadRequestException("Cannot supply both 'disconnected=true' and 'accessToken' in the same request.");
        }
        if (Boolean.FALSE.equals(disconnected) && newAccessToken == null && !entity.isTokenConfigured()) {
            throw new BadRequestException("Cannot reactivate an account without an existing or newly provided 'accessToken'.");
        }

        String encryptedToken = null;
        if (newAccessToken != null) {
            encryptedToken = cryptoService.encrypt(newAccessToken, DEFAULT_TENANT_ID, entity.getId());
        }

        Instant now = Instant.now(clock);
        if (hasHandle) {
            entity.setHandle(newHandle);
        }
        if (hasDisplayName) {
            entity.setDisplayName(newDisplayName);
        }
        if (hasTokenExpiresAt) {
            entity.setTokenExpiresAt(newTokenExpiresAt);
        }

        if (Boolean.TRUE.equals(disconnected)) {
            entity.setStatus(InstagramAccountStoredStatus.DISCONNECTED);
            entity.setEncryptedAccessToken(null);
            entity.setTokenUpdatedAt(null);
        } else if (newAccessToken != null) {
            entity.setEncryptedAccessToken(encryptedToken);
            entity.setTokenUpdatedAt(now);
            entity.setStatus(InstagramAccountStoredStatus.ACTIVE);
        } else if (Boolean.FALSE.equals(disconnected)) {
            entity.setStatus(InstagramAccountStoredStatus.ACTIVE);
        }

        entity.setUpdatedAt(now);
        ThreadsAccount saved = accountRepository.save(entity);
        return toResponse(saved, now);
    }

    @Transactional
    public void deleteAccount(UUID id) {
        ThreadsAccount entity = accountRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NotFoundException("Threads account '" + id + "' was not found."));

        if (brandKitRepository.existsByThreadsAccountId(id)
                || jobRepository.existsByThreadsAccountId(id)
                || (scheduleRepository != null && scheduleRepository.existsByThreadsAccountId(id))
                || (topicRepository != null && topicRepository.existsByThreadsAccountId(id))
                || (autoQueueScheduleRepository != null && autoQueueScheduleRepository.existsByThreadsAccountId(id))) {
            throw new ConflictException(
                    "Threads account '" + id + "' cannot be deleted while referenced by a Brand Kit, Job, or Auto-Queue schedule/topic.");
        }

        try {
            accountRepository.delete(entity);
            accountRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Threads account '" + id + "' cannot be deleted while referenced by a Brand Kit or Job.");
        }
    }

    public static InstagramAccountDerivedStatus deriveStatus(ThreadsAccount account, Instant now) {
        if (account.getStatus() == InstagramAccountStoredStatus.DISCONNECTED || !account.isTokenConfigured()) {
            return InstagramAccountDerivedStatus.DISCONNECTED;
        }
        Instant expiresAt = account.getTokenExpiresAt();
        if (expiresAt != null) {
            if (expiresAt.isBefore(now)) {
                return InstagramAccountDerivedStatus.EXPIRED;
            }
            if (!expiresAt.isAfter(now.plus(EXPIRING_SOON_WINDOW))) {
                return InstagramAccountDerivedStatus.EXPIRING_SOON;
            }
        }
        return InstagramAccountDerivedStatus.ACTIVE;
    }

    private static ThreadsAccountResponse toResponse(ThreadsAccount account, Instant now) {
        return new ThreadsAccountResponse(
                account.getId(),
                account.getTenantId(),
                account.getThreadsUserId(),
                account.getHandle(),
                account.getDisplayName(),
                deriveStatus(account, now),
                account.getTokenExpiresAt() != null ? account.getTokenExpiresAt().toString() : null,
                account.getTokenUpdatedAt() != null ? account.getTokenUpdatedAt().toString() : null,
                account.isTokenConfigured(),
                account.getCreatedAt().toString(),
                account.getUpdatedAt().toString());
    }

    private static String requireNonBlankMax(String raw, String field, int maxLength) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException("'" + field + "' is required.");
        }
        String trimmed = raw.trim();
        if (trimmed.length() > maxLength) {
            throw new BadRequestException("'" + field + "' must be at most " + maxLength + " characters.");
        }
        return trimmed;
    }

    private static String normalizeOptionalMax(String raw, String field, int maxLength) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > maxLength) {
            throw new BadRequestException("'" + field + "' must be at most " + maxLength + " characters.");
        }
        return trimmed;
    }

    private static Instant parseOptionalInstant(String raw, String field) {
        try {
            return TimestampParser.parseOptionalInstant(raw, field);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException(ex.getMessage());
        }
    }

    private static Instant parseRequiredInstant(String raw, String field) {
        try {
            return TimestampParser.parseRequiredInstant(raw, field);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException(ex.getMessage());
        }
    }

    public static class BadRequestException extends RuntimeException {
        public BadRequestException(String message) {
            super(message);
        }
    }

    public static class NotFoundException extends RuntimeException {
        public NotFoundException(String message) {
            super(message);
        }
    }

    public static class ConflictException extends RuntimeException {
        public ConflictException(String message) {
            super(message);
        }
    }
}
