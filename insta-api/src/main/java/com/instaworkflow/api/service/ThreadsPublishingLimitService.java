package com.instaworkflow.api.service;

import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.ThreadsAccount;
import com.instaworkflow.api.repository.ThreadsAccountRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ThreadsPublishingLimitService {

    public static final int DEFAULT_QUOTA_TOTAL = 250;
    public static final int DEFAULT_DURATION_SECONDS = 86400;

    private final ThreadsAccountRepository accountRepository;
    private final ThreadsCredentialResolver credentialResolver;
    private final RestClient restClient;

    @Autowired
    public ThreadsPublishingLimitService(
            ThreadsAccountRepository accountRepository,
            ThreadsCredentialResolver credentialResolver,
            ThreadsProperties threadsProperties) {
        this(
                accountRepository,
                credentialResolver,
                RestClient.builder()
                        .baseUrl(threadsProperties != null
                                && threadsProperties.getApiUrl() != null
                                && !threadsProperties.getApiUrl().isBlank()
                                ? threadsProperties.getApiUrl().trim()
                                : ThreadsProperties.DEFAULT_API_URL)
                        .build());
    }

    public ThreadsPublishingLimitService(
            ThreadsAccountRepository accountRepository,
            ThreadsCredentialResolver credentialResolver,
            RestClient restClient) {
        this.accountRepository = accountRepository;
        this.credentialResolver = credentialResolver;
        this.restClient = restClient;
    }

    public PublishingLimitResponse getPublishingLimit(UUID accountId) {
        ThreadsAccount account = accountRepository
                .findByIdAndTenantId(accountId, ThreadsAccountService.DEFAULT_TENANT_ID)
                .orElseThrow(() -> new ThreadsAccountService.NotFoundException(
                        "Threads account '" + accountId + "' was not found."));

        Job lookupJob = new Job();
        lookupJob.setTenantId(account.getTenantId());
        lookupJob.setThreadsAccountId(account.getId());

        final ThreadsCredentialResolver.ResolvedCredentials credentials;
        try {
            credentials = credentialResolver.resolveForJob(lookupJob, false);
        } catch (EncryptionKeyUnavailableException enc) {
            throw enc;
        } catch (RuntimeException ex) {
            if (ex.getCause() instanceof EncryptionKeyUnavailableException enc) {
                throw enc;
            }
            throw new UpstreamThreadsException(
                    "Unable to resolve Threads credentials: " + SecretRedactor.redact(ex.getMessage()), ex);
        }

        if (credentials.threadsUserId() == null || credentials.threadsUserId().isBlank()
                || credentials.accessToken() == null || credentials.accessToken().isBlank()) {
            throw new UpstreamThreadsException("Threads credentials are incomplete for account '" + accountId + "'.");
        }

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> response = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/{threadsUserId}/threads_publishing_limit")
                            .queryParam("fields", "quota_usage,config")
                            .queryParam("access_token", "{accessToken}")
                            .build(Map.of(
                                    "threadsUserId", credentials.threadsUserId(),
                                    "accessToken", credentials.accessToken())))
                    .retrieve()
                    .body(Map.class);

            if (response == null || !(response.get("data") instanceof List<?> dataList) || dataList.isEmpty()) {
                throw new UpstreamThreadsException("Threads publishing limit API returned an empty payload.");
            }
            if (!(dataList.get(0) instanceof Map<?, ?> entry)) {
                throw new UpstreamThreadsException("Threads publishing limit API returned an invalid entry.");
            }

            int quotaUsage = toNonNegativeInt(entry.get("quota_usage"), 0);
            int quotaTotal = DEFAULT_QUOTA_TOTAL;
            int durationSeconds = DEFAULT_DURATION_SECONDS;
            if (entry.get("config") instanceof Map<?, ?> config) {
                quotaTotal = toNonNegativeInt(config.get("quota_total"), DEFAULT_QUOTA_TOTAL);
                durationSeconds = toNonNegativeInt(config.get("quota_duration"), DEFAULT_DURATION_SECONDS);
            }
            return new PublishingLimitResponse(quotaUsage, quotaTotal, durationSeconds);
        } catch (UpstreamThreadsException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new UpstreamThreadsException(
                    "Failed to fetch Threads publishing limit: " + SecretRedactor.redact(ex.getMessage()), ex);
        }
    }

    private static int toNonNegativeInt(Object value, int fallback) {
        if (value instanceof Number n) {
            return Math.max(n.intValue(), 0);
        }
        return fallback;
    }

    public record PublishingLimitResponse(int quotaUsage, int quotaTotal, int durationSeconds) {
    }

    public static class UpstreamThreadsException extends RuntimeException {
        public UpstreamThreadsException(String message) {
            super(message);
        }

        public UpstreamThreadsException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
