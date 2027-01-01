package com.instaworkflow.api.service;

import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

@Service
public class ThreadsCredentialResolver {

    public static final long DEFAULT_TENANT_ID = 1L;
    public static final String GLOBAL_CREDENTIAL_LABEL = "THREADS_ACCESS_TOKEN";

    private final ThreadsAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final ThreadsTokenCryptoService cryptoService;
    private final ThreadsProperties threadsProperties;
    private final Clock clock;

    @Autowired
    public ThreadsCredentialResolver(
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            ThreadsTokenCryptoService cryptoService,
            ThreadsProperties threadsProperties) {
        this(accountRepository, brandKitRepository, cryptoService, threadsProperties, Clock.systemUTC());
    }

    public ThreadsCredentialResolver(
            ThreadsAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            ThreadsTokenCryptoService cryptoService,
            ThreadsProperties threadsProperties,
            Clock clock) {
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.cryptoService = cryptoService;
        this.threadsProperties = threadsProperties;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public ResolvedCredentials resolveForJob(Job job, boolean dryRun) {
        if (job == null) {
            throw new AccountCredentialException("Job is required to resolve Threads credentials.");
        }

        long tenantId = job.getTenantId() != null ? job.getTenantId() : DEFAULT_TENANT_ID;
        UUID jobAccountId = job.getThreadsAccountId();
        String brandKitId = job.getBrandKitId() != null && !job.getBrandKitId().isBlank()
                ? job.getBrandKitId().trim()
                : null;

        if (jobAccountId != null) {
            if (accountRepository == null || cryptoService == null) {
                throw new AccountCredentialException(
                        "Threads account repository is unavailable to resolve account '" + jobAccountId + "'.");
            }
            ThreadsAccount account = accountRepository.findByIdAndTenantId(jobAccountId, tenantId)
                    .orElseThrow(() -> new AccountCredentialException(
                            "Threads account '" + jobAccountId + "' was not found."));
            return resolveFromAccount(account, tenantId);
        }

        if (brandKitId != null && brandKitRepository != null) {
            BrandKitEntity kit = brandKitRepository.findByIdAndTenantId(brandKitId, tenantId)
                    .orElse(null);
            if (kit != null && kit.getThreadsAccountId() != null) {
                if (accountRepository == null || cryptoService == null) {
                    throw new AccountCredentialException(
                            "Threads account repository is unavailable to resolve Brand Kit '" + brandKitId + "'.");
                }
                UUID kitAccountId = kit.getThreadsAccountId();
                ThreadsAccount account = accountRepository.findByIdAndTenantId(kitAccountId, tenantId)
                        .orElseThrow(() -> new AccountCredentialException(
                                "Threads account '" + kitAccountId + "' linked to Brand Kit '" + brandKitId + "' was not found."));
                return resolveFromAccount(account, tenantId);
            }
        }

        String accountId = threadsProperties != null && threadsProperties.getAccount() != null
                ? threadsProperties.getAccount().getId()
                : null;
        String accessToken = threadsProperties != null && threadsProperties.getAccess() != null
                ? threadsProperties.getAccess().getToken()
                : null;

        if (!dryRun && (accountId == null || accountId.isBlank() || accessToken == null || accessToken.isBlank())) {
            throw new IllegalStateException("Threads credentials are not configured");
        }
        return new ResolvedCredentials(accountId, accessToken, null, GLOBAL_CREDENTIAL_LABEL, true);
    }

    private ResolvedCredentials resolveFromAccount(ThreadsAccount account, long tenantId) {
        String handle = account.getHandle() != null && !account.getHandle().isBlank()
                ? account.getHandle()
                : account.getId().toString();
        InstagramAccountDerivedStatus status = ThreadsAccountService.deriveStatus(account, Instant.now(clock));

        if (status == InstagramAccountDerivedStatus.DISCONNECTED) {
            throw new AccountCredentialException(
                    "Threads account " + handle + " is disconnected or missing an access token.");
        }
        if (status == InstagramAccountDerivedStatus.EXPIRED) {
            throw new AccountCredentialException(
                    "Threads account " + handle + " access token has expired.");
        }
        if (!account.isTokenConfigured()) {
            throw new AccountCredentialException(
                    "Threads account " + handle + " has no configured access token.");
        }

        final String plaintextToken;
        try {
            plaintextToken = cryptoService.decrypt(account.getEncryptedAccessToken(), tenantId, account.getId());
        } catch (EncryptionKeyUnavailableException | TokenDecryptionException ex) {
            throw new AccountCredentialException(
                    "Failed to decrypt credentials for Threads account " + handle + ": " + ex.getMessage(), ex);
        }

        if (plaintextToken == null || plaintextToken.isBlank()) {
            throw new AccountCredentialException(
                    "Threads account " + handle + " decrypted access token is blank.");
        }
        if (account.getThreadsUserId() == null || account.getThreadsUserId().isBlank()) {
            throw new AccountCredentialException(
                    "Threads account " + handle + " is missing a threadsUserId.");
        }

        return new ResolvedCredentials(account.getThreadsUserId(), plaintextToken, account.getId(), handle, false);
    }

    public record ResolvedCredentials(
            String threadsUserId,
            String accessToken,
            UUID accountIdOrNull,
            String handleOrLabel,
            boolean isGlobalFallback) {
    }
}
