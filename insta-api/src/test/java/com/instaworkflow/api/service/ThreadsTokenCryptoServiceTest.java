package com.instaworkflow.api.service;

import org.junit.jupiter.api.Test;

import java.util.Base64;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ThreadsTokenCryptoServiceTest {

    private static String validBase64Key() {
        byte[] key = new byte[32];
        for (int i = 0; i < key.length; i++) {
            key[i] = (byte) (i + 7);
        }
        return Base64.getEncoder().encodeToString(key);
    }

    @Test
    void roundTripsTokenWithTenantAndAccountAad() {
        ThreadsTokenCryptoService crypto = new ThreadsTokenCryptoService(validBase64Key(), "1");
        UUID accountId = UUID.randomUUID();
        String encrypted = crypto.encrypt("TH_SECRET_TOKEN_123", 1L, accountId);

        assertTrue(encrypted.startsWith("v1:1:"));
        assertEquals("TH_SECRET_TOKEN_123", crypto.decrypt(encrypted, 1L, accountId));
        assertThrows(TokenDecryptionException.class, () -> crypto.decrypt(encrypted, 1L, UUID.randomUUID()));
    }

    @Test
    void missingKeyThrowsEncryptionKeyUnavailableWithThreadsVarName() {
        ThreadsTokenCryptoService crypto = new ThreadsTokenCryptoService("", "1");
        EncryptionKeyUnavailableException ex = assertThrows(
                EncryptionKeyUnavailableException.class,
                () -> crypto.encrypt("tok", 1L, UUID.randomUUID()));
        assertTrue(ex.getMessage().contains("THREADS_TOKEN_ENCRYPTION_KEY"));
    }
}
