package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.config.InstagramProperties;
import com.instaworkflow.api.controller.GenerationController;
import com.instaworkflow.api.controller.GenerationControllerAdvice;
import com.instaworkflow.api.dto.GenerationRequest;
import com.instaworkflow.api.entity.BrandKitEntity;
import com.instaworkflow.api.entity.InstagramAccount;
import com.instaworkflow.api.entity.InstagramAccountStoredStatus;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import com.instaworkflow.api.repository.PostInsightRepository;
import com.instaworkflow.api.service.CodeValidationService;
import com.instaworkflow.api.service.GenerationService;
import com.instaworkflow.api.service.GitHubMetadataService;
import com.instaworkflow.api.service.InstagramTokenCryptoService;
import com.instaworkflow.api.service.JobEventService;
import com.instaworkflow.api.service.NotificationService;
import com.instaworkflow.api.service.PublisherScheduler;
import com.instaworkflow.api.service.RenderingService;
import com.instaworkflow.api.service.storage.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "instagram.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "instagram.encryption.key-version=1",
        "instagram.dry-run=true"
})
class MultiAccountRoutingTests {

    private static final byte[] VALID_PNG_BYTES = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    @Autowired
    private WebApplicationContext wac;

    @Autowired
    private BrandKitRepository brandKitRepository;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private JobRepository jobRepository;

    @Autowired
    private PostInsightRepository postInsightRepository;

    @Autowired
    private InstagramTokenCryptoService cryptoService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        postInsightRepository.deleteAll();
        jobRepository.deleteAll();
        brandKitRepository.deleteAll();
        accountRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(wac).build();
    }

    private InstagramAccount saveAccount(String igUserId, String handle, String token) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        InstagramAccount acc = new InstagramAccount();
        acc.setId(id);
        acc.setTenantId(1L);
        acc.setIgUserId(igUserId);
        acc.setHandle(handle);
        acc.setStatus(InstagramAccountStoredStatus.ACTIVE);
        acc.setEncryptedAccessToken(cryptoService.encrypt(token, 1L, id));
        acc.setTokenUpdatedAt(now);
        acc.setTokenExpiresAt(now.plusSeconds(30L * 24 * 3600));
        acc.setCreatedAt(now);
        acc.setUpdatedAt(now);
        return accountRepository.saveAndFlush(acc);
    }

    private BrandKitEntity saveBrandKit(String id, String name, String handle, UUID accountId) {
        Instant now = Instant.now();
        BrandKitEntity kit = new BrandKitEntity();
        kit.setId(id);
        kit.setTenantId(1L);
        kit.setInstagramAccountId(accountId);
        kit.setVersion(1);
        kit.setName(name);
        kit.setHandle(handle);
        kit.setInitials("BK");
        kit.setAccent("#00ADD8");
        kit.setSecondaryAccent("#8B5CF6");
        kit.setBgHex("#0B0F19");
        kit.setSurfaceHex("#1E293B");
        kit.setBgStyle("radial");
        kit.setFontPair("space-jetbrains");
        kit.setCtaFooter("");
        kit.setDefault(false);
        kit.setCreatedAt(now);
        kit.setUpdatedAt(now);
        return brandKitRepository.saveAndFlush(kit);
    }

    @Test
    void req06_brandKitPutBindsPreservesClearsAndValidatesInstagramAccountId() throws Exception {
        InstagramAccount accA = saveAccount("111", "@go_bits", "token-a");

        // Bind valid account
        mockMvc.perform(put("/api/v1/brand-kits/kit-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Go Bits",
                                  "handle": "@go_bits",
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(accA.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()));

        // GET list and detail include binding
        mockMvc.perform(get("/api/v1/brand-kits"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].instagramAccountId").value(accA.getId().toString()));

        mockMvc.perform(get("/api/v1/brand-kits/kit-a"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()));

        // Omitted instagramAccountId preserves existing binding
        mockMvc.perform(put("/api/v1/brand-kits/kit-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Go Bits Renamed",
                                  "handle": "@go_bits"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Go Bits Renamed"))
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()));

        // Explicit null clears binding
        mockMvc.perform(put("/api/v1/brand-kits/kit-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Go Bits Unlinked",
                                  "handle": "@go_bits",
                                  "instagramAccountId": null
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramAccountId").value(nullValue()));

        // Nonexistent UUID returns 400
        UUID unknown = UUID.randomUUID();
        mockMvc.perform(put("/api/v1/brand-kits/kit-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Bad Account",
                                  "handle": "@go_bits",
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(unknown)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("not found")));

        // Malformed UUID returns 400
        mockMvc.perform(put("/api/v1/brand-kits/kit-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Malformed UUID",
                                  "handle": "@go_bits",
                                  "instagramAccountId": "not-a-uuid"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("UUID")));

        // Malformed JSON / trailing garbage returns 400
        mockMvc.perform(put("/api/v1/brand-kits/kit-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Go\",\"handle\":\"@go\"} trailing"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("JSON")));
    }

    @Test
    void req07_createSnapshotsAccountSurvivesKitRebindAndHandlesUnlinkedKit() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", "tok-a");
        InstagramAccount accB = saveAccount("222", "@acct_b", "tok-b");
        BrandKitEntity kitA = saveBrandKit("kit-a", "Kit A", "@acct_a", accA.getId());
        BrandKitEntity kitUnlinked = saveBrandKit("kit-unlinked", "Kit Unlinked", "@unlinked", null);

        // Linked kit snapshots account A and mediaFormat=CAROUSEL
        String createdJson = mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go channels",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "brandKitId": "%s",
                                  "mediaFormat": "   "
                                }
                                """.formatted(kitA.getId())))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.tenantId").value(1))
                .andExpect(jsonPath("$.brandKitId").value(kitA.getId()))
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()))
                .andExpect(jsonPath("$.mediaFormat").value("CAROUSEL"))
                .andReturn().getResponse().getContentAsString();
        String jobAId = objectMapper.readTree(createdJson).get("jobId").asText();

        // Rebind kitA to account B; existing job snapshot must remain account A
        kitA.setInstagramAccountId(accB.getId());
        brandKitRepository.saveAndFlush(kitA);

        mockMvc.perform(get("/api/v1/carousels/{jobId}", jobAId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()));

        // Valid unlinked kit with omitted account persists null instagramAccountId
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Unlinked deck",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "brandKitId": "%s"
                                }
                                """.formatted(kitUnlinked.getId())))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.brandKitId").value(kitUnlinked.getId()))
                .andExpect(jsonPath("$.instagramAccountId").value(nullValue()))
                .andExpect(jsonPath("$.mediaFormat").value("CAROUSEL"));

        // Valid unlinked kit with explicit account snapshots explicit account
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Unlinked with explicit",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "brandKitId": "%s",
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(kitUnlinked.getId(), accB.getId())))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.instagramAccountId").value(accB.getId().toString()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"SINGLE_IMAGE", "STORY", "REEL", "VIDEO", "CAROUSEL_V2"})
    void req07_postRejectsReservedAndUnknownMediaFormatsWithoutCreatingJob(String mediaFormat) throws Exception {
        long before = jobRepository.count();

        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Go",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "mediaFormat": "%s"
                                }
                                """.formatted(mediaFormat)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("CAROUSEL")));

        assertThat(jobRepository.count()).isEqualTo(before);
    }

    @Test
    void req07_postRejectsMismatchedOrNonexistentBrandKitAndAccount() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", "tok-a");
        InstagramAccount accB = saveAccount("222", "@acct_b", "tok-b");
        BrandKitEntity kitA = saveBrandKit("kit-a", "Kit A", "@acct_a", accA.getId());
        long before = jobRepository.count();

        // Linked kit A + different explicit account B -> 400
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Mismatch",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "brandKitId": "%s",
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(kitA.getId(), accB.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("does not match")));

        // Nonexistent brandKitId -> 400
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Missing kit",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "brandKitId": "does-not-exist"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("not found")));

        // Nonexistent instagramAccountId -> 400
        mockMvc.perform(post("/api/v1/carousels")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Missing account",
                                  "pillar": "Go Bites",
                                  "tone": "educational",
                                  "instagramAccountId": "%s"
                                }
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("not found")));

        assertThat(jobRepository.count()).isEqualTo(before);
    }

    @Test
    void req07_uploadValidatesRoutingAndMediaFormatBeforeUploadingSlides() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", "tok-a");
        InstagramAccount accB = saveAccount("222", "@acct_b", "tok-b");
        BrandKitEntity kitA = saveBrandKit("kit-a", "Kit A", "@acct_a", accA.getId());

        StorageService storageService = mock(StorageService.class);
        when(storageService.saveImage(any(byte[].class), anyString()))
                .thenReturn("https://res.cloudinary.com/demo/slide.png");

        InstagramProperties props = new InstagramProperties();
        props.setDryRun(true);
        GenerationService genService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                storageService,
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class),
                brandKitRepository,
                accountRepository);
        MockMvc uploadMvc = MockMvcBuilders.standaloneSetup(
                        new GenerationController(genService, mock(JobEventService.class), props))
                .setControllerAdvice(new GenerationControllerAdvice())
                .build();

        MockMultipartFile png = new MockMultipartFile("files", "slide.png", MediaType.IMAGE_PNG_VALUE, VALID_PNG_BYTES);

        // Reserved mediaFormat rejected before any upload call
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(png)
                        .param("topic", "reel-test")
                        .param("mediaFormat", "REEL"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("CAROUSEL")));

        // Mismatched brandKitId + instagramAccountId rejected before any upload call
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(png)
                        .param("topic", "mismatch-test")
                        .param("brandKitId", kitA.getId())
                        .param("instagramAccountId", accB.getId().toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("does not match")));

        verifyNoInteractions(storageService);

        // Valid linked upload snapshots account A
        uploadMvc.perform(multipart("/api/v1/carousels/upload")
                        .file(png)
                        .param("topic", "linked-upload")
                        .param("brandKitId", kitA.getId())
                        .param("mediaFormat", "CAROUSEL"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tenantId").value(1))
                .andExpect(jsonPath("$.brandKitId").value(kitA.getId()))
                .andExpect(jsonPath("$.instagramAccountId").value(accA.getId().toString()))
                .andExpect(jsonPath("$.mediaFormat").value("CAROUSEL"));
    }

    @Test
    void req07_listCarouselsFiltersByInstagramAccountIdAloneAndWithDateRange() throws Exception {
        InstagramAccount accA = saveAccount("111", "@acct_a", "tok-a");
        InstagramAccount accB = saveAccount("222", "@acct_b", "tok-b");

        Job j1 = new Job("a-in-range", JobStatus.APPROVED);
        j1.setTenantId(1L);
        j1.setInstagramAccountId(accA.getId());
        j1.setScheduledAt(LocalDateTime.of(2026, 12, 10, 10, 0));
        jobRepository.saveAndFlush(j1);

        Job j2 = new Job("a-out-range", JobStatus.APPROVED);
        j2.setTenantId(1L);
        j2.setInstagramAccountId(accA.getId());
        j2.setScheduledAt(LocalDateTime.of(2027, 2, 10, 10, 0));
        jobRepository.saveAndFlush(j2);

        Job j3 = new Job("b-in-range", JobStatus.APPROVED);
        j3.setTenantId(1L);
        j3.setInstagramAccountId(accB.getId());
        j3.setScheduledAt(LocalDateTime.of(2026, 12, 12, 10, 0));
        jobRepository.saveAndFlush(j3);

        // Unlinked legacy job
        Job jLegacy = new Job("legacy", JobStatus.COMPLETED);
        jLegacy.setTenantId(1L);
        jLegacy.setScheduledAt(LocalDateTime.of(2026, 12, 15, 10, 0));
        jobRepository.saveAndFlush(jLegacy);

        // Filter by account A only
        mockMvc.perform(get("/api/v1/carousels")
                        .param("instagramAccountId", accA.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].instagramAccountId").value(accA.getId().toString()))
                .andExpect(jsonPath("$[1].instagramAccountId").value(accA.getId().toString()));

        // Combine account A + date range
        mockMvc.perform(get("/api/v1/carousels")
                        .param("instagramAccountId", accA.getId().toString())
                        .param("from", "2026-12-01")
                        .param("to", "2027-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].topic").value("a-in-range"));

        // Malformed UUID -> 400
        mockMvc.perform(get("/api/v1/carousels")
                        .param("instagramAccountId", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error", containsString("instagramAccountId")));
    }

    @Test
    void req07_generationServiceRejectsNullRepositoryWhenRoutingSpecified() {
        GenerationService legacyService = new GenerationService(
                mock(ChatModel.class),
                mock(RenderingService.class),
                mock(StorageService.class),
                jobRepository,
                mock(GitHubMetadataService.class),
                mock(JobEventService.class),
                mock(CodeValidationService.class),
                mock(NotificationService.class),
                mock(PublisherScheduler.class));

        GenerationRequest req = GenerationRequest.builder()
                .topic("Go")
                .pillar("Go Bites")
                .tone("educational")
                .brandKitId("some-kit")
                .build();

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> legacyService.processGeneration(req, 1L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BrandKitRepository");
    }

    @Test
    void req07_nullOrBlankMediaFormatInCarouselResponseDefaultsToCarousel() throws Exception {
        Job nullFormat = new Job("null-format", JobStatus.COMPLETED);
        nullFormat.setId(UUID.randomUUID());
        nullFormat.setTenantId(1L);
        nullFormat.setMediaFormat(null);
        assertThat(GenerationController.CarouselResponse.from(nullFormat, false).mediaFormat())
                .isEqualTo("CAROUSEL");

        Job blankFormat = new Job("blank-format", JobStatus.COMPLETED);
        blankFormat.setId(UUID.randomUUID());
        blankFormat.setTenantId(1L);
        blankFormat.setMediaFormat("   ");
        assertThat(GenerationController.CarouselResponse.from(blankFormat, false).mediaFormat())
                .isEqualTo("CAROUSEL");

        Job job = new Job("default-format", JobStatus.COMPLETED);
        job.setTenantId(1L);
        job.setMediaFormat(null);
        Job saved = jobRepository.saveAndFlush(job);

        JsonNode body = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/carousels/{jobId}", saved.getId()))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString());

        assertThat(body.get("mediaFormat").asText()).isEqualTo("CAROUSEL");
    }
}
