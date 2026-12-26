package com.instaworkflow.api.service;

import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

@Service
public class InstagramCredentialResolver {

    public static final long DEFAULT_TENANT_ID = 1L;
    public static final String GLOBAL_CREDENTIAL_LABEL = "INSTAGRAM_ACCESS_TOKEN";

    private final InstagramAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final InstagramTokenCryptoService cryptoService;
    private final InstagramProperties instagramProperties;
    private final Clock clock;

    @Autowired
    public InstagramCredentialResolver(
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            InstagramTokenCryptoService cryptoService,
            InstagramProperties instagramProperties) {
        this(accountRepository, brandKitRepository, cryptoService, instagramProperties, Clock.systemUTC());
    }

    public InstagramCredentialResolver(
            InstagramAccountRepository accountRepository,
            BrandKitRepository brandKitRepository,
            InstagramTokenCryptoService cryptoService,
            InstagramProperties instagramProperties,
            Clock clock) {
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.cryptoService = cryptoService;
        this.instagramProperties = instagramProperties;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public ResolvedCredentials resolveForJob(Job job, boolean dryRun) {
        if (job == null) {
            throw new AccountCredentialException("Job is required to resolve Instagram credentials.");
        }

        long tenantId = job.getTenantId() != null ? job.getTenantId() : DEFAULT_TENANT_ID;
        UUID jobAccountId = job.getInstagramAccountId();
        String brandKitId = job.getBrandKitId() != null && !job.getBrandKitId().isBlank()
                ? job.getBrandKitId().trim()
                : null;

        if (jobAccountId != null) {
            if (accountRepository == null || cryptoService == null) {
                throw new AccountCredentialException(
                        "Instagram account repository is unavailable to resolve account '" + jobAccountId + "'.");
            }
            InstagramAccount account = accountRepository.findByIdAndTenantId(jobAccountId, tenantId)
                    .orElseThrow(() -> new AccountCredentialException(
                            "Instagram account '" + jobAccountId + "' was not found."));
            return resolveFromAccount(account, tenantId);
        }

        if (brandKitId != null) {
            if (brandKitRepository == null || accountRepository == null || cryptoService == null) {
                throw new AccountCredentialException(
                        "Repositories are unavailable to resolve Brand Kit '" + brandKitId + "'.");
            }
            BrandKitEntity kit = brandKitRepository.findByIdAndTenantId(brandKitId, tenantId)
                    .orElseThrow(() -> new AccountCredentialException(
                            "Brand Kit '" + brandKitId + "' was not found."));
            UUID kitAccountId = kit.getInstagramAccountId();
            if (kitAccountId == null) {
                throw new AccountCredentialException(
                        "Brand Kit '" + brandKitId + "' is not linked to an Instagram account.");
            }
            InstagramAccount account = accountRepository.findByIdAndTenantId(kitAccountId, tenantId)
                    .orElseThrow(() -> new AccountCredentialException(
                            "Instagram account '" + kitAccountId + "' linked to Brand Kit '" + brandKitId + "' was not found."));
            return resolveFromAccount(account, tenantId);
        }

        String accountId = instagramProperties != null && instagramProperties.getAccount() != null
                ? instagramProperties.getAccount().getId()
                : null;
        String accessToken = instagramProperties != null && instagramProperties.getAccess() != null
                ? instagramProperties.getAccess().getToken()
                : null;

        if (!dryRun && (accountId == null || accountId.isBlank() || accessToken == null || accessToken.isBlank())) {
            throw new IllegalStateException("Instagram credentials are not configured");
        }
        return new ResolvedCredentials(accountId, accessToken, null, GLOBAL_CREDENTIAL_LABEL, true);
    }

    private ResolvedCredentials resolveFromAccount(InstagramAccount account, long tenantId) {
        String handle = account.getHandle() != null && !account.getHandle().isBlank()
                ? account.getHandle()
                : account.getId().toString();
        InstagramAccountDerivedStatus status = InstagramAccountService.deriveStatus(account, Instant.now(clock));

        if (status == InstagramAccountDerivedStatus.DISCONNECTED) {
            throw new AccountCredentialException(
                    "Instagram account " + handle + " is disconnected or missing an access token.");
        }
        if (status == InstagramAccountDerivedStatus.EXPIRED) {
            throw new AccountCredentialException(
                    "Instagram account " + handle + " access token has expired.");
        }
        if (!account.isTokenConfigured()) {
            throw new AccountCredentialException(
                    "Instagram account " + handle + " has no configured access token.");
        }

        final String plaintextToken;
        try {
            plaintextToken = cryptoService.decrypt(account.getEncryptedAccessToken(), tenantId, account.getId());
        } catch (EncryptionKeyUnavailableException | TokenDecryptionException ex) {
            throw new AccountCredentialException(
                    "Failed to decrypt credentials for Instagram account " + handle + ": " + ex.getMessage(), ex);
        }

        if (plaintextToken == null || plaintextToken.isBlank()) {
            throw new AccountCredentialException(
                    "Instagram account " + handle + " decrypted access token is blank.");
        }
        if (account.getIgUserId() == null || account.getIgUserId().isBlank()) {
            throw new AccountCredentialException(
                    "Instagram account " + handle + " is missing an igUserId.");
        }

        return new ResolvedCredentials(account.getIgUserId(), plaintextToken, account.getId(), handle, false);
    }

    public record ResolvedCredentials(
            String igUserId,
            String accessToken,
            UUID accountIdOrNull,
            String handleOrLabel,
            boolean isGlobalFallback) {
    }
}
