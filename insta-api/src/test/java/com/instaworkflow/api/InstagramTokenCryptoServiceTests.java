package com.instaworkflow.api;

import com.instaworkflow.api.service.EncryptionKeyUnavailableException;
import com.instaworkflow.api.service.InstagramTokenCryptoService;
import com.instaworkflow.api.service.TokenDecryptionException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Base64;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InstagramTokenCryptoServiceTests {

    private static final String VALID_KEY =
            Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());
    private static final long TENANT_ID = 1L;
    private static final UUID ACCOUNT_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID OTHER_ACCOUNT_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");
    private static final String SECRET = "IGQVJ-super-secret-token-value-12345";

    @Test
    void encryptDecryptRoundTripUsesFreshIvPerCall() {
        InstagramTokenCryptoService crypto = new InstagramTokenCryptoService(VALID_KEY, "1");

        String env1 = crypto.encrypt(SECRET, TENANT_ID, ACCOUNT_ID);
        String env2 = crypto.encrypt(SECRET, TENANT_ID, ACCOUNT_ID);

        assertThat(env1).startsWith("v1:1:");
        assertThat(env2).startsWith("v1:1:");
        assertThat(env1).isNotEqualTo(env2);
        assertThat(env1).doesNotContain(SECRET);
        assertThat(crypto.decrypt(env1, TENANT_ID, ACCOUNT_ID)).isEqualTo(SECRET);
        assertThat(crypto.decrypt(env2, TENANT_ID, ACCOUNT_ID)).isEqualTo(SECRET);
    }

    @Test
    void decryptRejectsTamperedCiphertextWithoutLeakingSecrets() {
        InstagramTokenCryptoService crypto = new InstagramTokenCryptoService(VALID_KEY, "1");
        String envelope = crypto.encrypt(SECRET, TENANT_ID, ACCOUNT_ID);
        String[] parts = envelope.split(":");
        byte[] ct = Base64.getDecoder().decode(parts[3]);
        ct[0] = (byte) (ct[0] ^ 0xFF);
        String tampered = parts[0] + ":" + parts[1] + ":" + parts[2] + ":" + Base64.getEncoder().encodeToString(ct);

        assertThatThrownBy(() -> crypto.decrypt(tampered, TENANT_ID, ACCOUNT_ID))
                .isInstanceOf(TokenDecryptionException.class)
                .satisfies(ex -> {
                    assertThat(ex.getMessage()).doesNotContain(SECRET);
                    assertThat(ex.getMessage()).doesNotContain(parts[3]);
                    assertThat(ex.getMessage()).doesNotContain(tampered);
                });
    }

    @Test
    void decryptRejectsAadSwapAcrossAccountOrTenant() {
        InstagramTokenCryptoService crypto = new InstagramTokenCryptoService(VALID_KEY, "1");
        String envelope = crypto.encrypt(SECRET, TENANT_ID, ACCOUNT_ID);

        assertThatThrownBy(() -> crypto.decrypt(envelope, TENANT_ID, OTHER_ACCOUNT_ID))
                .isInstanceOf(TokenDecryptionException.class)
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(SECRET).doesNotContain(envelope));

        assertThatThrownBy(() -> crypto.decrypt(envelope, TENANT_ID + 1, ACCOUNT_ID))
                .isInstanceOf(TokenDecryptionException.class)
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(SECRET).doesNotContain(envelope));
    }

    @Test
    void decryptRejectsKeyVersionMismatch() {
        InstagramTokenCryptoService v1 = new InstagramTokenCryptoService(VALID_KEY, "1");
        InstagramTokenCryptoService v2 = new InstagramTokenCryptoService(VALID_KEY, "2");
        String envelope = v1.encrypt(SECRET, TENANT_ID, ACCOUNT_ID);

        assertThatThrownBy(() -> v2.decrypt(envelope, TENANT_ID, ACCOUNT_ID))
                .isInstanceOf(TokenDecryptionException.class)
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(SECRET).doesNotContain(envelope));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {
            "   ",
            "not-an-envelope",
            "v2:1:aaaa:bbbb",
            "v1:1:only-three",
            "v1:1:!!!:!!!",
            "v1:1:AAAA:AAAAAAAAAAAAAAAAAAAAAA==",
            "v1:1:AAAAAAAAAAAAAAAA:AAAA"
    })
    void decryptRejectsMalformedEnvelopes(String badEnvelope) {
        InstagramTokenCryptoService crypto = new InstagramTokenCryptoService(VALID_KEY, "1");

        assertThatThrownBy(() -> crypto.decrypt(badEnvelope, TENANT_ID, ACCOUNT_ID))
                .isInstanceOf(TokenDecryptionException.class);
    }

    @Test
    void missingOrInvalidKeyFailsClosedWithoutCrashingConstruction() {
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
        String longKey = Base64.getEncoder().encodeToString(new byte[33]);
        String badBase64 = "not-valid-base64!!!";

        for (String key : new String[]{null, "", "   ", shortKey, longKey, badBase64}) {
            InstagramTokenCryptoService crypto = new InstagramTokenCryptoService(key, "1");
            assertThatThrownBy(() -> crypto.encrypt(SECRET, TENANT_ID, ACCOUNT_ID))
                    .isInstanceOf(EncryptionKeyUnavailableException.class)
                    .satisfies(ex -> {
                        assertThat(ex.getMessage()).doesNotContain(SECRET);
                        if (key != null && !key.isBlank()) {
                            assertThat(ex.getMessage()).doesNotContain(key);
                        }
                    });
        }
    }

    @Test
    void decryptValidatesKeyAndKeyVersionBeforeVersionMismatch() {
        InstagramTokenCryptoService v1 = new InstagramTokenCryptoService(VALID_KEY, "1");
        String envelope = v1.encrypt(SECRET, TENANT_ID, ACCOUNT_ID);

        InstagramTokenCryptoService colonVersion = new InstagramTokenCryptoService(VALID_KEY, "bad:ver");
        assertThatThrownBy(() -> colonVersion.decrypt(envelope, TENANT_ID, ACCOUNT_ID))
                .isInstanceOf(EncryptionKeyUnavailableException.class);

        InstagramTokenCryptoService missingKeyDifferentVersion = new InstagramTokenCryptoService("", "2");
        assertThatThrownBy(() -> missingKeyDifferentVersion.decrypt(envelope, TENANT_ID, ACCOUNT_ID))
                .isInstanceOf(EncryptionKeyUnavailableException.class);
    }
}
