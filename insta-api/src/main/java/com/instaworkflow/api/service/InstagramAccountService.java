package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.instaworkflow.api.dto.CreateInstagramAccountRequest;
import com.instaworkflow.api.dto.InstagramAccountResponse;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.repository.AutoQueueScheduleRepository;
import com.instaworkflow.api.repository.AutoQueueTopicRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.instaworkflow.api.util.TimestampParser;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class InstagramAccountService {

    public static final long DEFAULT_TENANT_ID = 1L;
    private static final int MAX_SHORT_LENGTH = 128;
    private static final int MAX_DISPLAY_NAME_LENGTH = 255;
    private static final Duration EXPIRING_SOON_WINDOW = Duration.ofDays(7);

    private final InstagramAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final JobRepository jobRepository;
    private final AutoQueueScheduleRepository autoQueueScheduleRepository;
    private final AutoQueueTopicRepository autoQueueTopicRepository;
    private final InstagramTokenCryptoService cryptoService;
    private final Clock clock;

    @Autowired
    public InstagramAccountService(
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            AutoQueueScheduleRepository autoQueueScheduleRepository,
            AutoQueueTopicRepository autoQueueTopicRepository,
            InstagramTokenCryptoService cryptoService) {
        this(accountRepository, brandKitRepository, jobRepository,
                autoQueueScheduleRepository, autoQueueTopicRepository,
                cryptoService, Clock.systemUTC());
    }

    public InstagramAccountService(
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            InstagramTokenCryptoService cryptoService) {
        this(accountRepository, brandKitRepository, jobRepository, null, null, cryptoService, Clock.systemUTC());
    }

    public InstagramAccountService(
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            InstagramTokenCryptoService cryptoService,
            Clock clock) {
        this(accountRepository, brandKitRepository, jobRepository, null, null, cryptoService, clock);
    }

    public InstagramAccountService(
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            JobRepository jobRepository,
            AutoQueueScheduleRepository autoQueueScheduleRepository,
            AutoQueueTopicRepository autoQueueTopicRepository,
            InstagramTokenCryptoService cryptoService,
            Clock clock) {
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.jobRepository = jobRepository;
        this.autoQueueScheduleRepository = autoQueueScheduleRepository;
        this.autoQueueTopicRepository = autoQueueTopicRepository;
        this.cryptoService = cryptoService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<InstagramAccountResponse> listAccounts() {
        Instant now = Instant.now(clock);
        return accountRepository.findByTenantIdOrderByHandleAsc(DEFAULT_TENANT_ID)
                .stream()
                .map(account -> toResponse(account, now))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<InstagramAccountResponse> getAccount(UUID id) {
        Instant now = Instant.now(clock);
        return accountRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .map(account -> toResponse(account, now));
    }

    @Transactional
    public InstagramAccountResponse createAccount(CreateInstagramAccountRequest request) {
        if (request == null) {
            throw new BadRequestException("Request body is required.");
        }
        String igUserId = requireNonBlankMax(request.igUserId(), "igUserId", MAX_SHORT_LENGTH);
        String handle = requireNonBlankMax(request.handle(), "handle", MAX_SHORT_LENGTH);
        String displayName = normalizeOptionalMax(request.displayName(), "displayName", MAX_DISPLAY_NAME_LENGTH);
        if (request.accessToken() == null || request.accessToken().isBlank()) {
            throw new BadRequestException("'accessToken' is required.");
        }
        Instant tokenExpiresAt = parseOptionalInstant(request.tokenExpiresAt(), "tokenExpiresAt");

        if (accountRepository.existsByTenantIdAndIgUserId(DEFAULT_TENANT_ID, igUserId)) {
            throw new ConflictException("An Instagram account with igUserId '" + igUserId + "' already exists.");
        }

        UUID id = UUID.randomUUID();
        String encryptedToken = cryptoService.encrypt(request.accessToken(), DEFAULT_TENANT_ID, id);

        Instant now = Instant.now(clock);
        InstagramAccount entity = new InstagramAccount();
        entity.setId(id);
        entity.setTenantId(DEFAULT_TENANT_ID);
        entity.setIgUserId(igUserId);
        entity.setHandle(handle);
        entity.setDisplayName(displayName);
        entity.setEncryptedAccessToken(encryptedToken);
        entity.setTokenExpiresAt(tokenExpiresAt);
        entity.setTokenUpdatedAt(now);
        entity.setStatus(InstagramAccountStoredStatus.ACTIVE);
        entity.setCreatedAt(now);
        entity.setUpdatedAt(now);

        try {
            InstagramAccount saved = accountRepository.saveAndFlush(entity);
            return toResponse(saved, now);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("An Instagram account with igUserId '" + igUserId + "' already exists.");
        }
    }

    @Transactional
    public InstagramAccountResponse patchAccount(UUID id, JsonNode root) {
        if (root == null || !root.isObject()) {
            throw new BadRequestException("Request body must be a JSON object.");
        }

        InstagramAccount entity = accountRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NotFoundException("Instagram account '" + id + "' was not found."));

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

        // Validate state transitions before invoking cryptoService so invalid combos return 400 before 503.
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
        InstagramAccount saved = accountRepository.save(entity);
        return toResponse(saved, now);
    }

    @Transactional
    public void deleteAccount(UUID id) {
        InstagramAccount entity = accountRepository.findByIdAndTenantId(id, DEFAULT_TENANT_ID)
                .orElseThrow(() -> new NotFoundException("Instagram account '" + id + "' was not found."));

        boolean referencedByAutoQueue = (autoQueueScheduleRepository != null && autoQueueScheduleRepository.existsByInstagramAccountId(id))
                || (autoQueueTopicRepository != null && autoQueueTopicRepository.existsByInstagramAccountId(id));
        if (brandKitRepository.existsByInstagramAccountId(id)
                || jobRepository.existsByInstagramAccountId(id)
                || referencedByAutoQueue) {
            throw new ConflictException("Instagram account '" + id + "' cannot be deleted while referenced by a Brand Kit, Job, or Auto-Queue record.");
        }

        try {
            accountRepository.delete(entity);
            accountRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Instagram account '" + id + "' cannot be deleted while referenced by a Brand Kit, Job, or Auto-Queue record.");
        }
    }

    public static InstagramAccountDerivedStatus deriveStatus(InstagramAccount account, Instant now) {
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

    private static InstagramAccountResponse toResponse(InstagramAccount account, Instant now) {
        return new InstagramAccountResponse(
                account.getId(),
                account.getTenantId(),
                account.getIgUserId(),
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
