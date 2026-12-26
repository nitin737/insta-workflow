package com.instaworkflow.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.repository.BrandKitRepository;
import com.instaworkflow.api.repository.InstagramAccountRepository;
import com.instaworkflow.api.repository.JobRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@TestPropertySource(properties = {
        "instagram.encryption.key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
        "instagram.encryption.key-version=1"
})
class InstagramAccountKeyedWebMvcTests {

    private static final String SECRET = "IGQVJ-wac-converter-test-secret";

    @Autowired
    private WebApplicationContext wac;

    @Autowired
    private InstagramAccountRepository accountRepository;

    @Autowired
    private BrandKitRepository brandKitRepository;

    @Autowired
    private JobRepository jobRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        cleanTables();
        mockMvc = MockMvcBuilders.webAppContextSetup(wac).build();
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
    void fullWebContextRoundTripsCreateGetAndPatchThroughSpringMvcConverters() throws Exception {
        MvcResult created = mockMvc.perform(post("/api/v1/instagram-accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "igUserId": "178414999999999",
                                  "handle": "@wac_account",
                                  "displayName": "WAC Account",
                                  "accessToken": "%s"
                                }
                                """.formatted(SECRET)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.handle").value("@wac_account"))
                .andExpect(jsonPath("$.tokenConfigured").value(true))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andReturn();

        String createBody = created.getResponse().getContentAsString();
        assertThat(createBody).doesNotContain(SECRET).doesNotContain("tokenHint");
        JsonNode json = objectMapper.readTree(createBody);
        UUID id = UUID.fromString(json.get("id").asText());

        mockMvc.perform(get("/api/v1/instagram-accounts/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.displayName").value("WAC Account"));

        mockMvc.perform(patch("/api/v1/instagram-accounts/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value(nullValue()));
    }
}
