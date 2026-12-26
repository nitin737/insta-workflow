package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.controller.InstagramAccountController;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountDerivedStatus;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.service.InstagramAccountService;
import com.instaworkflow.api.service.InstagramTokenCryptoService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class InstagramAccountControllerTests {

    private static final String VALID_KEY =
            Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());
    private static final Instant FIXED_NOW = Instant.parse("2026-12-27T12:00:00Z");
    private static final String RAW_TOKEN_1 = "IGQVJ-primary-secret-token-alpha";
    private static final String RAW_TOKEN_2 = "IGQVJ-rotated-secret-token-omega";

    @Autowired
    private WebApplicationContext wac;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc blankKeyMvc;
    private MockMvc keyedMvc;
    private InstagramTokenCryptoService keyedCrypto;

    @BeforeEach
    void setUp() {
        cleanTables();
        blankKeyMvc = MockMvcBuilders.webAppContextSetup(wac).build();
        keyedCrypto = new InstagramTokenCryptoService(VALID_KEY, "1");
        InstagramAccountService keyedService = new InstagramAccountService(
                accountRepository,
                brandKitRepository,
                jobRepository,
                keyedCrypto,
                Clock.fixed(FIXED_NOW, ZoneOffset.UTC));
        keyedMvc = MockMvcBuilders.standaloneSetup(new InstagramAccountController(keyedService)).build();
    }

    @AfterEach
    void tearDown() {
        cleanTables();
    }

    private void cleanTables() {
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        accountRepository.deleteAll();
    }

    @Test
    void flywayV1AndV2DefaultJobsMediaFormatToCarousel() {
        UUID jobId = UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO jobs (id, topic, status) VALUES (?, ?, ?)",
                jobId,
                "flyway-default-check",
                "PENDING");

        String mediaFormat = jdbcTemplate.queryForObject(
                "SELECT media_format FROM jobs WHERE id = ?",
                String.class,
                jobId);
        assertThat(mediaFormat).isEqualTo("CAROUSEL");
    }

    @Test
    void blankEncryptionKeyBootsAndReturns503WithoutMutatingRows() throws Exception {
        String createPayload = """
                {
                  "igUserId": "178414000000001",
                  "handle": "@nokey_acct",
                  "accessToken": "%s"
                }
                """.formatted(RAW_TOKEN_1);

        blankKeyMvc.perform(post("/api/v1/instagram-accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createPayload))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").exists());

        assertThat(accountRepository.count()).isZero();

        // Seed an existing row via keyed service, then attempt token rotation under blank key
        UUID id = createAccountViaKeyedMvc("178414000000002", "@existing_acct", "Existing", RAW_TOKEN_1, null);
        InstagramAccount before = accountRepository.findById(id).orElseThrow();

        blankKeyMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accessToken\":\"" + RAW_TOKEN_2 + "\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error").exists());

        InstagramAccount after = accountRepository.findById(id).orElseThrow();
        assertThat(after.getEncryptedAccessToken()).isEqualTo(before.getEncryptedAccessToken());
        assertThat(after.getTokenUpdatedAt()).isEqualTo(before.getTokenUpdatedAt());

        // Invalid transition combos must return 400 BEFORE the 503 key check
        blankKeyMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disconnected\":true,\"accessToken\":\"" + RAW_TOKEN_2 + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());

        // Disconnect (no key required), then attempt disconnected=false with no token -> 400 before 503
        blankKeyMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disconnected\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DISCONNECTED"));

        blankKeyMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disconnected\":false}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void createListGetSortByHandleAndHideSecretsAndTokenHint() throws Exception {
        UUID idB = createAccountViaKeyedMvc("ig-b", "@zeta_dev", "Zeta", RAW_TOKEN_1, FIXED_NOW.plus(Duration.ofDays(30)).toString());
        UUID idA = createAccountViaKeyedMvc("ig-a", "@alpha_dev", null, RAW_TOKEN_2, null);

        MvcResult listResult = keyedMvc.perform(get("/api/v1/instagram-accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(idA.toString()))
                .andExpect(jsonPath("$[0].handle").value("@alpha_dev"))
                .andExpect(jsonPath("$[0].tokenConfigured").value(true))
                .andExpect(jsonPath("$[0].tokenUpdatedAt").value(FIXED_NOW.toString()))
                .andExpect(jsonPath("$[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$[1].id").value(idB.toString()))
                .andExpect(jsonPath("$[1].handle").value("@zeta_dev"))
                .andReturn();

        String listJson = listResult.getResponse().getContentAsString();
        assertThat(listJson).doesNotContain(RAW_TOKEN_1);
        assertThat(listJson).doesNotContain(RAW_TOKEN_2);
        assertThat(listJson).doesNotContain("tokenHint");
        assertThat(listJson).doesNotContain("encryptedAccessToken");

        InstagramAccount stored = accountRepository.findById(idB).orElseThrow();
        assertThat(stored.getEncryptedAccessToken()).startsWith("v1:1:");
        assertThat(stored.getEncryptedAccessToken()).doesNotContain(RAW_TOKEN_1);
        assertThat(keyedCrypto.decrypt(stored.getEncryptedAccessToken(), 1L, idB)).isEqualTo(RAW_TOKEN_1);
        assertThat(stored.toString())
                .doesNotContain(stored.getEncryptedAccessToken())
                .doesNotContain(RAW_TOKEN_1)
                .contains("tokenConfigured=true");

        keyedMvc.perform(get("/api/v1/instagram-accounts/{id}", idB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Zeta"))
                .andExpect(jsonPath("$.tokenHint").doesNotExist());

        keyedMvc.perform(get("/api/v1/instagram-accounts/not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value(containsString("id")));

        keyedMvc.perform(get("/api/v1/instagram-accounts/{id}", UUID.randomUUID()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void deriveStatusHandlesAllStatesAndBoundaries() {
        InstagramAccount disconnected = new InstagramAccount();
        disconnected.setStatus(InstagramAccountStoredStatus.DISCONNECTED);
        disconnected.setEncryptedAccessToken("v1:1:x:y");
        assertThat(InstagramAccountService.deriveStatus(disconnected, FIXED_NOW))
                .isEqualTo(InstagramAccountDerivedStatus.DISCONNECTED);

        InstagramAccount blankToken = new InstagramAccount();
        blankToken.setStatus(InstagramAccountStoredStatus.ACTIVE);
        blankToken.setEncryptedAccessToken("   ");
        assertThat(InstagramAccountService.deriveStatus(blankToken, FIXED_NOW))
                .isEqualTo(InstagramAccountDerivedStatus.DISCONNECTED);

        InstagramAccount expired = new InstagramAccount();
        expired.setStatus(InstagramAccountStoredStatus.ACTIVE);
        expired.setEncryptedAccessToken("v1:1:x:y");
        expired.setTokenExpiresAt(FIXED_NOW.minusSeconds(1));
        assertThat(InstagramAccountService.deriveStatus(expired, FIXED_NOW))
                .isEqualTo(InstagramAccountDerivedStatus.EXPIRED);

        InstagramAccount expiringNow = new InstagramAccount();
        expiringNow.setStatus(InstagramAccountStoredStatus.ACTIVE);
        expiringNow.setEncryptedAccessToken("v1:1:x:y");
        expiringNow.setTokenExpiresAt(FIXED_NOW);
        assertThat(InstagramAccountService.deriveStatus(expiringNow, FIXED_NOW))
                .isEqualTo(InstagramAccountDerivedStatus.EXPIRING_SOON);

        InstagramAccount expiringAtSevenDays = new InstagramAccount();
        expiringAtSevenDays.setStatus(InstagramAccountStoredStatus.ACTIVE);
        expiringAtSevenDays.setEncryptedAccessToken("v1:1:x:y");
        expiringAtSevenDays.setTokenExpiresAt(FIXED_NOW.plus(Duration.ofDays(7)));
        assertThat(InstagramAccountService.deriveStatus(expiringAtSevenDays, FIXED_NOW))
                .isEqualTo(InstagramAccountDerivedStatus.EXPIRING_SOON);

        InstagramAccount active = new InstagramAccount();
        active.setStatus(InstagramAccountStoredStatus.ACTIVE);
        active.setEncryptedAccessToken("v1:1:x:y");
        active.setTokenExpiresAt(FIXED_NOW.plus(Duration.ofDays(7)).plusSeconds(1));
        assertThat(InstagramAccountService.deriveStatus(active, FIXED_NOW))
                .isEqualTo(InstagramAccountDerivedStatus.ACTIVE);
    }

    @Test
    void patchHandlesOmittedVsNullRotationDisconnectAndValidation() throws Exception {
        String initialExp = FIXED_NOW.plus(Duration.ofDays(3)).toString();
        UUID id = createAccountViaKeyedMvc("ig-patch", "@patch_me", "Initial Name", RAW_TOKEN_1, initialExp);

        // Omitting displayName and tokenExpiresAt preserves them
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"handle\":\"@patched_handle\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.handle").value("@patched_handle"))
                .andExpect(jsonPath("$.displayName").value("Initial Name"))
                .andExpect(jsonPath("$.tokenExpiresAt").value(initialExp))
                .andExpect(jsonPath("$.status").value("EXPIRING_SOON"));

        // Explicit null clears displayName and tokenExpiresAt
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":null,\"tokenExpiresAt\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value(nullValue()))
                .andExpect(jsonPath("$.tokenExpiresAt").value(nullValue()))
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        // Blank handle / accessToken and bad ISO instant return 400
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"handle\":\"  \"}"))
                .andExpect(status().isBadRequest());
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accessToken\":\"\"}"))
                .andExpect(status().isBadRequest());
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tokenExpiresAt\":\"not-a-timestamp\"}"))
                .andExpect(status().isBadRequest());

        // Disconnect clears encryptedAccessToken and tokenUpdatedAt
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"disconnected\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DISCONNECTED"))
                .andExpect(jsonPath("$.tokenConfigured").value(false))
                .andExpect(jsonPath("$.tokenUpdatedAt").value(nullValue()));

        InstagramAccount disconnectedRow = accountRepository.findById(id).orElseThrow();
        assertThat(disconnectedRow.getEncryptedAccessToken()).isNull();
        assertThat(disconnectedRow.getTokenUpdatedAt()).isNull();

        // Reactivating with a new accessToken succeeds and updates ciphertext
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accessToken\":\"" + RAW_TOKEN_2 + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.tokenConfigured").value(true))
                .andExpect(jsonPath("$.tokenUpdatedAt").value(FIXED_NOW.toString()));

        InstagramAccount rotatedRow = accountRepository.findById(id).orElseThrow();
        assertThat(keyedCrypto.decrypt(rotatedRow.getEncryptedAccessToken(), 1L, id)).isEqualTo(RAW_TOKEN_2);
    }

    @Test
    void duplicateIgUserIdReturns409AndLeavesExistingRowUnchanged() throws Exception {
        UUID id = createAccountViaKeyedMvc("dup-ig-user", "@orig", "Original", RAW_TOKEN_1, null);

        String dupPayload = """
                {
                  "igUserId": "dup-ig-user",
                  "handle": "@duplicate",
                  "accessToken": "%s"
                }
                """.formatted(RAW_TOKEN_2);

        keyedMvc.perform(post("/api/v1/instagram-accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").exists());

        assertThat(accountRepository.count()).isEqualTo(1);
        InstagramAccount existing = accountRepository.findById(id).orElseThrow();
        assertThat(existing.getHandle()).isEqualTo("@orig");
    }

    @Test
    void deleteBlocksWhenReferencedByBrandKitOrAnyJobAndAllowsUnreferenced() throws Exception {
        UUID kitAcct = createAccountViaKeyedMvc("ig-kit", "@kit_acct", null, RAW_TOKEN_1, null);
        UUID activeJobAcct = createAccountViaKeyedMvc("ig-active", "@active_acct", null, RAW_TOKEN_1, null);
        UUID terminalJobAcct = createAccountViaKeyedMvc("ig-term", "@term_acct", null, RAW_TOKEN_1, null);
        UUID freeAcct = createAccountViaKeyedMvc("ig-free", "@free_acct", null, RAW_TOKEN_1, null);

        BrandKitEntity kit = new BrandKitEntity();
        kit.setId("kit-ref-test");
        kit.setTenantId(1L);
        kit.setVersion(1);
        kit.setName("Ref Kit");
        kit.setHandle("@kit_acct");
        kit.setInitials("RK");
        kit.setAccent("#00ADD8");
        kit.setSecondaryAccent("#8B5CF6");
        kit.setBgHex("#0B0F19");
        kit.setSurfaceHex("#1E293B");
        kit.setBgStyle("solid");
        kit.setFontPair("system-mono");
        kit.setCtaFooter("");
        kit.setDefault(false);
        kit.setInstagramAccountId(kitAcct);
        kit.setCreatedAt(FIXED_NOW);
        kit.setUpdatedAt(FIXED_NOW);
        brandKitRepository.saveAndFlush(kit);

        Job activeJob = new Job("active-job", JobStatus.APPROVED);
        activeJob.setTenantId(1L);
        activeJob.setInstagramAccountId(activeJobAcct);
        jobRepository.saveAndFlush(activeJob);

        Job terminalJob = new Job("terminal-job", JobStatus.PUBLISHED);
        terminalJob.setTenantId(1L);
        terminalJob.setInstagramAccountId(terminalJobAcct);
        jobRepository.saveAndFlush(terminalJob);

        keyedMvc.perform(delete("/api/v1/instagram-accounts/{id}", kitAcct))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").exists());
        keyedMvc.perform(delete("/api/v1/instagram-accounts/{id}", activeJobAcct))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").exists());
        keyedMvc.perform(delete("/api/v1/instagram-accounts/{id}", terminalJobAcct))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").exists());

        assertThat(accountRepository.existsById(kitAcct)).isTrue();
        assertThat(accountRepository.existsById(activeJobAcct)).isTrue();
        assertThat(accountRepository.existsById(terminalJobAcct)).isTrue();

        keyedMvc.perform(delete("/api/v1/instagram-accounts/{id}", freeAcct))
                .andExpect(status().isNoContent());
        assertThat(accountRepository.existsById(freeAcct)).isFalse();
    }

    @Test
    void invalidKeysReturn503OverHttpAndPatchRejectsTrailingTokensAndAcceptsOffsetDateTime() throws Exception {
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
        for (String badKey : new String[]{"not-valid-base64!!!", shortKey}) {
            InstagramAccountService badKeyService = new InstagramAccountService(
                    accountRepository,
                    brandKitRepository,
                    jobRepository,
                    new InstagramTokenCryptoService(badKey, "1"),
                    Clock.fixed(FIXED_NOW, ZoneOffset.UTC));
            MockMvc badKeyMvc = MockMvcBuilders.standaloneSetup(new InstagramAccountController(badKeyService)).build();

            badKeyMvc.perform(post("/api/v1/instagram-accounts")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"igUserId\":\"ig-bad\",\"handle\":\"@bad\",\"accessToken\":\"" + RAW_TOKEN_1 + "\"}"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.error").exists());
        }
        assertThat(accountRepository.count()).isZero();

        // Offset ISO-8601 date-time (+05:30) parses cleanly and normalizes to UTC instant
        UUID id = createAccountViaKeyedMvc(
                "ig-offset",
                "@offset_acct",
                "Offset",
                RAW_TOKEN_1,
                "2026-12-27T17:30:00+05:30");
        keyedMvc.perform(get("/api/v1/instagram-accounts/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenExpiresAt").value("2026-12-27T12:00:00Z"));

        // Trailing garbage after JSON object returns 400 and does not mutate account
        keyedMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"handle\":\"@hijacked\"} trailing-garbage"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Invalid JSON request body."));
        assertThat(accountRepository.findById(id).orElseThrow().getHandle()).isEqualTo("@offset_acct");

        // @PreUpdate guards jobs.media_format from being cleared on update
        Job job = new Job("update-media-format", JobStatus.PENDING);
        job.setTenantId(1L);
        job = jobRepository.saveAndFlush(job);
        job.setMediaFormat("   ");
        job = jobRepository.saveAndFlush(job);
        assertThat(job.getMediaFormat()).isEqualTo("CAROUSEL");
    }

    private UUID createAccountViaKeyedMvc(
            String igUserId,
            String handle,
            String displayName,
            String accessToken,
            String tokenExpiresAt) throws Exception {
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"igUserId\":\"").append(igUserId).append("\",");
        sb.append("\"handle\":\"").append(handle).append("\",");
        if (displayName != null) {
            sb.append("\"displayName\":\"").append(displayName).append("\",");
        }
        if (tokenExpiresAt != null) {
            sb.append("\"tokenExpiresAt\":\"").append(tokenExpiresAt).append("\",");
        }
        sb.append("\"accessToken\":\"").append(accessToken).append("\"}");

        MvcResult result = keyedMvc.perform(post("/api/v1/instagram-accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(sb.toString()))
                .andExpect(status().isCreated())
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain(accessToken);
        assertThat(body).doesNotContain("tokenHint");
        JsonNode json = objectMapper.readTree(body);
        return UUID.fromString(json.get("id").asText());
    }
}
