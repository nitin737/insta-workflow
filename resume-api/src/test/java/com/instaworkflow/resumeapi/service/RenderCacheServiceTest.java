package com.instaworkflow.resumeapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.resumeapi.model.EngineType;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class RenderCacheServiceTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void computesDeterministicKeyRegardlessOfThemeOrder() throws Exception {
        RenderCacheService cache = new RenderCacheService(10);
        JsonNode data1 = mapper.readTree("{\"basics\":{\"name\":\"Ada\",\"email\":\"ada@example.com\"}}");
        JsonNode data2 = mapper.readTree("{\"basics\":{\"email\":\"ada@example.com\",\"name\":\"Ada\"}}");

        Map<String, String> theme1 = new LinkedHashMap<>();
        theme1.put("primaryColor", "000000");
        theme1.put("fontFamily", "Inter");

        Map<String, String> theme2 = new LinkedHashMap<>();
        theme2.put("fontFamily", "Inter");
        theme2.put("primaryColor", "000000");

        String key1 = cache.computeKey("corporate", EngineType.HTML, theme1, data1);
        String key2 = cache.computeKey("corporate", EngineType.HTML, theme2, data2);
        assertEquals(key1, key2);
    }

    @Test
    void storesRetrievesAndEvictsOldestEntries() {
        RenderCacheService cache = new RenderCacheService(2);
        cache.put("k1", new byte[]{1});
        cache.put("k2", new byte[]{2});
        assertTrue(cache.get("k1").isPresent()); // access k1 so k2 is LRU

        cache.put("k3", new byte[]{3});
        assertEquals(2, cache.size());
        assertTrue(cache.get("k1").isPresent());
        assertTrue(cache.get("k2").isEmpty());
        assertTrue(cache.get("k3").isPresent());
    }
}
