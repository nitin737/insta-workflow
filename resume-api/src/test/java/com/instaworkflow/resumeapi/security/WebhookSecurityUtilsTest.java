package com.instaworkflow.resumeapi.security;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class WebhookSecurityUtilsTest {

    @Test
    void rejectsNonHttpSchemes() {
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("file:///etc/passwd", false));
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("ftp://example.com/hook", false));
    }

    @Test
    void rejectsLoopbackAndPrivateAddresses() {
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("http://127.0.0.1:8080/hook", false));
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("http://192.168.1.10/hook", false));
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("http://10.0.0.1/hook", false));
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("http://100.64.0.1/hook", false));
        assertThrows(IllegalArgumentException.class,
                () -> WebhookSecurityUtils.validateWebhookUrl("http://[fd00:ec2::254]/latest/meta-data/", false));
    }

    @Test
    void allowsPrivateAddressWhenExplicitlyEnabled() {
        assertDoesNotThrow(() -> WebhookSecurityUtils.validateWebhookUrl("http://127.0.0.1:8080/hook", true));
    }

    @Test
    void signsPayloadDeterministically() {
        byte[] payload = "hello-world".getBytes(StandardCharsets.UTF_8);
        String sig1 = WebhookSecurityUtils.signPayload(payload, "my-secret");
        String sig2 = WebhookSecurityUtils.signPayload(payload, "my-secret");
        String sigOther = WebhookSecurityUtils.signPayload(payload, "other-secret");

        assertNotNull(sig1);
        assertTrue(sig1.startsWith("sha256="));
        assertEquals(sig1, sig2);
        assertNotEquals(sig1, sigOther);
        assertNull(WebhookSecurityUtils.signPayload(payload, ""));
    }
}
