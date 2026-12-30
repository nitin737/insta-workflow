package com.instaworkflow.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.instaworkflow.api.entity.AiReelJobEntity;
import com.instaworkflow.api.entity.AiReelPolicyResultEntity;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.repository.AiReelPolicyResultRepository;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class AiReelPolicyService {
    public static final String POLICY_VERSION = "local-ai-reel-policy-1";
    public static final String PHASE_PRE_ASSET = "PRE_ASSET";
    public static final String PHASE_PRE_EXPORT = "PRE_EXPORT";
    public static final String PHASE_QUEUE_HANDOFF = "QUEUE_HANDOFF";

    public static final String STATUS_PASS = "PASS";
    public static final String STATUS_FAIL = "FAIL";
    public static final String STATUS_INCONCLUSIVE = "INCONCLUSIVE";

    public static final String CODE_OK = "POLICY_OK";
    public static final String CODE_BLOCKED = "POLICY_BLOCKED";
    public static final String CODE_REVIEW_REQUIRED = "POLICY_REVIEW_REQUIRED";

    private static final Set<String> VALID_PHASES = Set.of(PHASE_PRE_ASSET, PHASE_PRE_EXPORT, PHASE_QUEUE_HANDOFF);
    private static final List<String> MODERATION_BLOCK_MARKERS = List.of("[moderation:block]", "policy-reject");
    private static final List<String> MODERATION_REVIEW_MARKERS = List.of("[moderation:review]", "policy-review");

    private final AiReelMediaAdapterService mediaAdapters;
    private final InstagramAccountRepository accountRepository;
    private final BrandKitRepository brandKitRepository;
    private final AiReelPolicyResultRepository policyResultRepository;

    public AiReelPolicyService(AiReelMediaAdapterService mediaAdapters,
                               InstagramAccountRepository accountRepository,
                               BrandKitRepository brandKitRepository,
                               AiReelPolicyResultRepository policyResultRepository) {
        this.mediaAdapters = mediaAdapters;
        this.accountRepository = accountRepository;
        this.brandKitRepository = brandKitRepository;
        this.policyResultRepository = policyResultRepository;
    }

    public String normalizePhase(String rawPhase) {
        if (rawPhase == null || rawPhase.isBlank()) {
            return PHASE_PRE_EXPORT;
        }
        String normalized = rawPhase.trim().toUpperCase(Locale.ROOT).replace('-', '_');
        return VALID_PHASES.contains(normalized) ? normalized : null;
    }

    public PolicyEvaluation evaluateAndPersist(AiReelJobEntity job,
                                               JsonNode projectState,
                                               String phase,
                                               UUID accountIdOverride,
                                               String brandKitIdOverride,
                                               Long tenantId) {
        String normalizedPhase = normalizePhase(phase);
        if (normalizedPhase == null) {
            throw new IllegalArgumentException("Unsupported policy check phase: " + phase);
        }
        UUID effectiveAccountId = accountIdOverride != null ? accountIdOverride : job.getInstagramAccountId();
        String effectiveBrandKitId = brandKitIdOverride != null ? brandKitIdOverride : job.getBrandKitId();

        List<PolicyCheckResult> checks = new ArrayList<>();
        checks.add(checkModeration(projectState));
        checks.add(checkMusicLicensing(projectState));
        checks.add(checkConsentRights(projectState));
        checks.add(checkAccount(normalizedPhase, effectiveAccountId, tenantId));
        checks.add(checkBrandKit(effectiveAccountId, effectiveBrandKitId, tenantId));

        Instant now = Instant.now();
        for (PolicyCheckResult check : checks) {
            AiReelPolicyResultEntity entity = new AiReelPolicyResultEntity();
            entity.setId(UUID.randomUUID());
            entity.setJobId(job.getId());
            entity.setTenantId(tenantId);
            entity.setPhase(normalizedPhase);
            entity.setPolicyVersion(POLICY_VERSION);
            entity.setArea(check.area());
            entity.setStatus(check.status());
            entity.setCode(check.code());
            entity.setRemediation(SecretRedactor.redact(check.remediation()));
            entity.setCreatedAt(now);
            policyResultRepository.save(entity);
        }

        return summarize(normalizedPhase, checks);
    }

    public Map<String, Object> latestPolicyResponse(UUID jobId, Long tenantId) {
        List<AiReelPolicyResultEntity> all = policyResultRepository
                .findByJobIdAndTenantIdOrderByCreatedAtAsc(jobId, tenantId);
        if (all.isEmpty()) {
            Map<String, Object> response = new LinkedHashMap<>();
            response.put("policyVersion", POLICY_VERSION);
            response.put("status", "NOT_EVALUATED");
            response.put("code", "POLICY_NOT_EVALUATED");
            response.put("blocked", false);
            response.put("phase", null);
            response.put("checks", List.of());
            response.put("history", List.of());
            return response;
        }
        String latestPhase = all.get(all.size() - 1).getPhase();
        Map<String, PolicyCheckResult> latestByArea = new LinkedHashMap<>();
        for (AiReelPolicyResultEntity row : all) {
            if (latestPhase.equals(row.getPhase())) {
                latestByArea.put(row.getArea(), new PolicyCheckResult(
                        row.getArea(), row.getStatus(), row.getCode(), row.getRemediation()));
            }
        }
        PolicyEvaluation evaluation = summarize(latestPhase, new ArrayList<>(latestByArea.values()));
        Map<String, Object> response = evaluation.toResponseMap();
        response.put("history", all.stream().map(this::entityToMap).toList());
        return response;
    }

    public List<Map<String, Object>> latestChecksForJob(UUID jobId, Long tenantId) {
        Object checks = latestPolicyResponse(jobId, tenantId).get("checks");
        if (checks instanceof List<?> list) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> typed = (List<Map<String, Object>>) list;
            return typed;
        }
        return List.of();
    }

    private PolicyCheckResult checkModeration(JsonNode state) {
        JsonNode policy = state == null ? null : state.path("policy");
        String explicitStatus = text(policy, "moderationStatus");
        String combinedText = collectContentText(state).toLowerCase(Locale.ROOT);

        if (containsAny(combinedText, MODERATION_BLOCK_MARKERS)) {
            return new PolicyCheckResult(
                    "moderation",
                    STATUS_FAIL,
                    "MODERATION_REJECTED",
                    "Edit or remove blocked phrasing in the topic, script, or storyboard scenes, then reapprove.");
        }
        if (containsAny(combinedText, MODERATION_REVIEW_MARKERS)) {
            return new PolicyCheckResult(
                    "moderation",
                    STATUS_INCONCLUSIVE,
                    CODE_REVIEW_REQUIRED,
                    "Moderation check is inconclusive. Edit the flagged storyboard text or complete review before running assets or exporting.");
        }

        if (!explicitStatus.isBlank()) {
            String normalized = explicitStatus.toUpperCase(Locale.ROOT);
            if ("FAIL".equals(normalized) || "REJECTED".equals(normalized) || "BLOCKED".equals(normalized)) {
                return new PolicyCheckResult(
                        "moderation",
                        STATUS_FAIL,
                        "MODERATION_REJECTED",
                        "Content was rejected by the moderation check. Update the storyboard and reapprove before retrying.");
            }
            if ("PASS".equals(normalized) || "APPROVED".equals(normalized)) {
                return new PolicyCheckResult(
                        "moderation",
                        STATUS_PASS,
                        CODE_OK,
                        null);
            }
            return new PolicyCheckResult(
                    "moderation",
                    STATUS_INCONCLUSIVE,
                    CODE_REVIEW_REQUIRED,
                    "Moderation check returned an unresolved status. Resolve review before asset work or export.");
        }

        if (state == null || !state.path("storyboard").isObject()) {
            return new PolicyCheckResult(
                    "moderation",
                    STATUS_FAIL,
                    "MODERATION_INPUT_MISSING",
                    "Provide a valid storyboard before running policy moderation checks.");
        }
        return new PolicyCheckResult("moderation", STATUS_PASS, CODE_OK, null);
    }

    private PolicyCheckResult checkMusicLicensing(JsonNode state) {
        JsonNode policy = state == null ? null : state.path("policy");
        String explicitStatus = text(policy, "musicLicenseStatus");
        if (!explicitStatus.isBlank()) {
            String normalized = explicitStatus.toUpperCase(Locale.ROOT);
            if ("FAIL".equals(normalized) || "INVALID".equals(normalized) || "REJECTED".equals(normalized)) {
                return new PolicyCheckResult(
                        "music_licensing",
                        STATUS_FAIL,
                        "MUSIC_LICENSE_INVALID",
                        "Selected music license failed verification. Switch to silent ('none') or a bundled licensed track.");
            }
            if ("INCONCLUSIVE".equals(normalized) || "PENDING".equals(normalized) || "UNKNOWN".equals(normalized)) {
                return new PolicyCheckResult(
                        "music_licensing",
                        STATUS_INCONCLUSIVE,
                        CODE_REVIEW_REQUIRED,
                        "Music license provenance is inconclusive. Verify attribution/license metadata or choose silent ('none').");
            }
            if (!"PASS".equals(normalized) && !"VALID".equals(normalized)) {
                return new PolicyCheckResult(
                        "music_licensing",
                        STATUS_INCONCLUSIVE,
                        CODE_REVIEW_REQUIRED,
                        "Music license status is unrecognized. Switch to silent ('none') or a verified licensed track.");
            }
        }

        String trackId = extractMusicTrackId(state);
        if (trackId.isBlank() || "none".equalsIgnoreCase(trackId)) {
            return new PolicyCheckResult("music_licensing", STATUS_PASS, CODE_OK, null);
        }

        Optional<Map<String, Object>> metadataOpt = mediaAdapters.resolveMusicMetadata(trackId);
        if (metadataOpt.isEmpty()) {
            return new PolicyCheckResult(
                    "music_licensing",
                    STATUS_FAIL,
                    "MUSIC_TRACK_UNAVAILABLE",
                    "Music track '" + SecretRedactor.redact(trackId)
                            + "' is unavailable. Select silent ('none') or a cataloged licensed track.");
        }
        Map<String, Object> metadata = metadataOpt.get();
        String license = metadata.get("license") == null ? "" : String.valueOf(metadata.get("license")).trim();
        String attribution = metadata.get("attribution") == null ? "" : String.valueOf(metadata.get("attribution")).trim();
        String licenseStatus = metadata.get("licenseStatus") == null
                ? ""
                : String.valueOf(metadata.get("licenseStatus")).trim().toUpperCase(Locale.ROOT);

        if (license.isBlank() || !mediaAdapters.isAllowedLocalLicense(license)) {
            return new PolicyCheckResult(
                    "music_licensing",
                    STATUS_FAIL,
                    "MUSIC_LICENSE_INVALID",
                    "Music track '" + SecretRedactor.redact(trackId)
                            + "' has missing or invalid license metadata. Select silent ('none') or 'local-licensed-1'.");
        }
        if ("INCONCLUSIVE".equals(licenseStatus) || attribution.isBlank()) {
            return new PolicyCheckResult(
                    "music_licensing",
                    STATUS_INCONCLUSIVE,
                    CODE_REVIEW_REQUIRED,
                    "Music track '" + SecretRedactor.redact(trackId)
                            + "' lacks verified attribution/provenance. Complete license review or switch to silent ('none').");
        }
        return new PolicyCheckResult("music_licensing", STATUS_PASS, CODE_OK, null);
    }

    private PolicyCheckResult checkConsentRights(JsonNode state) {
        JsonNode policy = state == null ? null : state.path("policy");
        JsonNode config = state == null ? null : state.path("configuration");
        if (config != null && config.path("voiceCloning").asBoolean(false)) {
            return new PolicyCheckResult(
                    "consent_rights",
                    STATUS_FAIL,
                    "CONSENT_UNSUPPORTED_FEATURE",
                    "Voice cloning is out of scope for MVP and blocked. Disable voice cloning to proceed.");
        }

        boolean requiresConsent = policy != null && policy.path("requiresConsent").asBoolean(false);
        String consentArtifactId = text(policy, "consentArtifactId");
        String explicitStatus = text(policy, "consentStatus");

        if (requiresConsent && consentArtifactId.isBlank()) {
            return new PolicyCheckResult(
                    "consent_rights",
                    STATUS_FAIL,
                    "CONSENT_MISSING",
                    "Provide a valid consent/rights artifact reference or remove third-party likeness claims before proceeding.");
        }

        if (!explicitStatus.isBlank()) {
            String normalized = explicitStatus.toUpperCase(Locale.ROOT);
            if ("FAIL".equals(normalized) || "DENIED".equals(normalized)
                    || "REVOKED".equals(normalized) || "MISSING".equals(normalized)) {
                return new PolicyCheckResult(
                        "consent_rights",
                        STATUS_FAIL,
                        "CONSENT_REQUIRED",
                        "Required consent or rights check failed. Attach a valid consent reference or revise the Reel content.");
            }
            if ("PASS".equals(normalized) || "GRANTED".equals(normalized) || "VERIFIED".equals(normalized)) {
                return new PolicyCheckResult("consent_rights", STATUS_PASS, CODE_OK, null);
            }
            return new PolicyCheckResult(
                    "consent_rights",
                    STATUS_INCONCLUSIVE,
                    CODE_REVIEW_REQUIRED,
                    "Consent and rights verification is inconclusive. Confirm rights status before asset generation or export.");
        }

        return new PolicyCheckResult("consent_rights", STATUS_PASS, CODE_OK, null);
    }

    private PolicyCheckResult checkAccount(String phase, UUID accountId, Long tenantId) {
        if (accountId == null) {
            if (PHASE_QUEUE_HANDOFF.equals(phase)) {
                return new PolicyCheckResult(
                        "account",
                        STATUS_FAIL,
                        "ACCOUNT_REQUIRED",
                        "Select an active Instagram account before handing this Reel off to the queue.");
            }
            return new PolicyCheckResult("account", STATUS_PASS, CODE_OK, null);
        }
        Optional<InstagramAccount> accountOpt = accountRepository.findByIdAndTenantId(accountId, tenantId);
        if (accountOpt.isEmpty()) {
            return new PolicyCheckResult(
                    "account",
                    STATUS_FAIL,
                    "ACCOUNT_INVALID",
                    "Select an Instagram account that belongs to this tenant.");
        }
        InstagramAccount account = accountOpt.get();
        if (account.getStatus() == InstagramAccountStoredStatus.DISCONNECTED) {
            return new PolicyCheckResult(
                    "account",
                    STATUS_FAIL,
                    "ACCOUNT_DISCONNECTED",
                    "The selected Instagram account is disconnected. Reconnect it or choose an active account.");
        }
        if (account.getTokenExpiresAt() != null && account.getTokenExpiresAt().isBefore(Instant.now())) {
            return new PolicyCheckResult(
                    "account",
                    STATUS_FAIL,
                    "ACCOUNT_TOKEN_EXPIRED",
                    "The selected Instagram account token has expired. Rotate the token or select another active account.");
        }
        return new PolicyCheckResult("account", STATUS_PASS, CODE_OK, null);
    }

    private PolicyCheckResult checkBrandKit(UUID accountId, String brandKitId, Long tenantId) {
        if (brandKitId == null || brandKitId.isBlank()) {
            return new PolicyCheckResult("brand_kit", STATUS_PASS, CODE_OK, null);
        }
        Optional<BrandKitEntity> brandKitOpt = brandKitRepository.findByIdAndTenantId(brandKitId, tenantId);
        if (brandKitOpt.isEmpty()) {
            return new PolicyCheckResult(
                    "brand_kit",
                    STATUS_FAIL,
                    "BRAND_KIT_INVALID",
                    "Select a valid Brand Kit belonging to this tenant or clear the Brand Kit selection.");
        }
        BrandKitEntity brandKit = brandKitOpt.get();
        if (brandKit.getInstagramAccountId() != null) {
            if (accountId == null) {
                return new PolicyCheckResult(
                        "brand_kit",
                        STATUS_FAIL,
                        "ACCOUNT_REQUIRED",
                        "Select the Instagram account linked to this Brand Kit before continuing.");
            }
            if (!brandKit.getInstagramAccountId().equals(accountId)) {
                return new PolicyCheckResult(
                        "brand_kit",
                        STATUS_FAIL,
                        "BRAND_KIT_INCOMPATIBLE",
                        "The selected Brand Kit belongs to a different Instagram account. Choose a compatible Brand Kit.");
            }
        }
        return new PolicyCheckResult("brand_kit", STATUS_PASS, CODE_OK, null);
    }

    private PolicyEvaluation summarize(String phase, List<PolicyCheckResult> checks) {
        boolean hasInconclusive = checks.stream().anyMatch(c -> STATUS_INCONCLUSIVE.equals(c.status()));
        boolean hasFail = checks.stream().anyMatch(c -> STATUS_FAIL.equals(c.status()));
        String status = hasInconclusive ? STATUS_INCONCLUSIVE : (hasFail ? STATUS_FAIL : STATUS_PASS);
        String code = hasInconclusive ? CODE_REVIEW_REQUIRED : (hasFail ? CODE_BLOCKED : CODE_OK);
        boolean blocked = hasInconclusive || hasFail;
        String summary;
        if (hasInconclusive) {
            summary = "POLICY_REVIEW_REQUIRED: One or more required policy checks are inconclusive. Affected work is blocked until resolved.";
        } else if (hasFail) {
            summary = checks.stream()
                    .filter(c -> STATUS_FAIL.equals(c.status()) && c.remediation() != null)
                    .map(PolicyCheckResult::remediation)
                    .findFirst()
                    .orElse("One or more required policy checks failed. Remediate the blocked items before continuing.");
        } else {
            summary = "All local MVP policy checks passed.";
        }
        return new PolicyEvaluation(phase, POLICY_VERSION, status, code, blocked, checks, summary);
    }

    private String extractMusicTrackId(JsonNode state) {
        if (state == null) {
            return "none";
        }
        String fromConfig = text(state.path("configuration"), "musicTrackId");
        if (!fromConfig.isBlank()) {
            return fromConfig;
        }
        String fromAudio = text(state.path("audio"), "musicTrackId");
        if (!fromAudio.isBlank()) {
            return fromAudio;
        }
        return "none";
    }

    private String collectContentText(JsonNode state) {
        if (state == null) {
            return "";
        }
        StringBuilder builder = new StringBuilder();
        appendIfText(builder, state.path("source"));
        JsonNode storyboard = state.path("storyboard");
        if (storyboard.isObject()) {
            appendIfText(builder, storyboard.path("hook"));
            appendIfText(builder, storyboard.path("scriptSummary"));
            JsonNode scenes = storyboard.path("scenes");
            if (scenes.isArray()) {
                for (JsonNode scene : scenes) {
                    appendIfText(builder, scene.path("narration"));
                    appendIfText(builder, scene.path("visualPrompt"));
                }
            }
        }
        return builder.toString();
    }

    private void appendIfText(StringBuilder builder, JsonNode node) {
        if (node != null && node.isTextual()) {
            builder.append(' ').append(node.textValue());
        }
    }

    private boolean containsAny(String value, List<String> markers) {
        for (String marker : markers) {
            if (value.contains(marker)) {
                return true;
            }
        }
        return false;
    }

    private String text(JsonNode node, String field) {
        if (node == null || !node.isObject()) {
            return "";
        }
        JsonNode value = node.path(field);
        return value.isTextual() ? value.textValue().trim() : "";
    }

    private Map<String, Object> entityToMap(AiReelPolicyResultEntity entity) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("phase", entity.getPhase());
        map.put("policyVersion", entity.getPolicyVersion());
        map.put("area", entity.getArea());
        map.put("status", entity.getStatus());
        map.put("code", entity.getCode());
        map.put("remediation", entity.getRemediation());
        map.put("createdAt", entity.getCreatedAt());
        return map;
    }

    public record PolicyCheckResult(String area, String status, String code, String remediation) {
        public Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("area", area);
            map.put("status", status);
            map.put("code", code);
            map.put("remediation", remediation);
            return map;
        }
    }

    public record PolicyEvaluation(String phase,
                                   String policyVersion,
                                   String status,
                                   String code,
                                   boolean blocked,
                                   List<PolicyCheckResult> checks,
                                   String summary) {
        public Map<String, Object> toResponseMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("phase", phase);
            map.put("policyVersion", policyVersion);
            map.put("status", status);
            map.put("code", code);
            map.put("blocked", blocked);
            map.put("error", blocked ? summary : null);
            map.put("checks", checks.stream().map(PolicyCheckResult::toMap).toList());
            return map;
        }
    }
}
