package com.instaworkflow.api.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

/**
 * Encrypts and decrypts Threads access tokens using the same v1 AES-256-GCM envelope
 * format and {tenantId}:{accountId} AAD as {@link InstagramTokenCryptoService},
 * bound to dedicated {@code THREADS_TOKEN_ENCRYPTION_KEY} credentials.
 */
@Service
public class ThreadsTokenCryptoService {

    private static final String ENVELOPE_PREFIX = "v1";
    private static final String DEFAULT_KEY_VERSION = "1";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final String KEY_ALGORITHM = "AES";
    private static final int KEY_BYTES = 32;
    private static final int IV_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;
    private static final int GCM_TAG_BYTES = GCM_TAG_BITS / 8;

    private final String base64Key;
    private final String keyVersion;
    private final SecureRandom secureRandom = new SecureRandom();

    @Autowired
    public ThreadsTokenCryptoService(
            @Value("${threads.encryption.key:}") String base64Key,
            @Value("${threads.encryption.key-version:1}") String keyVersion) {
        this.base64Key = base64Key;
        this.keyVersion = (keyVersion == null || keyVersion.isBlank()) ? DEFAULT_KEY_VERSION : keyVersion.trim();
    }

    public String encrypt(String plaintext, long tenantId, UUID accountId) {
        if (plaintext == null || plaintext.isEmpty()) {
            throw new IllegalArgumentException("Access token must not be empty.");
        }
        if (accountId == null) {
            throw new IllegalArgumentException("Account id must not be null.");
        }
        SecretKeySpec key = resolveKey();

        byte[] iv = new byte[IV_BYTES];
        secureRandom.nextBytes(iv);

        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            cipher.updateAAD(buildAad(tenantId, accountId));
            byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));

            return ENVELOPE_PREFIX
                    + ":" + keyVersion
                    + ":" + Base64.getEncoder().encodeToString(iv)
                    + ":" + Base64.getEncoder().encodeToString(ciphertext);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to encrypt Threads access token.");
        }
    }

    public String decrypt(String envelope, long tenantId, UUID accountId) {
        if (envelope == null || envelope.isBlank()) {
            throw new TokenDecryptionException("Malformed token envelope.");
        }
        if (accountId == null) {
            throw new TokenDecryptionException("Account id must not be null for token decryption.");
        }

        String[] parts = envelope.split(":", -1);
        if (parts.length != 4 || !ENVELOPE_PREFIX.equals(parts[0])) {
            throw new TokenDecryptionException("Malformed token envelope.");
        }

        SecretKeySpec key = resolveKey();

        if (!keyVersion.equals(parts[1])) {
            throw new TokenDecryptionException("Token encryption key version mismatch.");
        }

        final byte[] iv;
        final byte[] ciphertext;
        try {
            iv = Base64.getDecoder().decode(parts[2]);
            ciphertext = Base64.getDecoder().decode(parts[3]);
        } catch (IllegalArgumentException ex) {
            throw new TokenDecryptionException("Malformed token envelope.");
        }

        if (iv.length != IV_BYTES || ciphertext.length < GCM_TAG_BYTES) {
            throw new TokenDecryptionException("Malformed token envelope.");
        }

        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            cipher.updateAAD(buildAad(tenantId, accountId));
            byte[] plaintext = cipher.doFinal(ciphertext);
            return new String(plaintext, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException ex) {
            throw new TokenDecryptionException("Failed to decrypt Threads access token.");
        }
    }

    private SecretKeySpec resolveKey() {
        if (keyVersion.contains(":")) {
            throw new EncryptionKeyUnavailableException(
                    "THREADS_TOKEN_ENCRYPTION_KEY_VERSION must not contain ':'.");
        }
        if (base64Key == null || base64Key.isBlank()) {
            throw new EncryptionKeyUnavailableException(
                    "THREADS_TOKEN_ENCRYPTION_KEY is not configured.");
        }
        final byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(base64Key.trim());
        } catch (IllegalArgumentException ex) {
            throw new EncryptionKeyUnavailableException(
                    "THREADS_TOKEN_ENCRYPTION_KEY is not valid Base64.");
        }
        if (decoded.length != KEY_BYTES) {
            throw new EncryptionKeyUnavailableException(
                    "THREADS_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.");
        }
        return new SecretKeySpec(decoded, KEY_ALGORITHM);
    }

    private static byte[] buildAad(long tenantId, UUID accountId) {
        return (tenantId + ":" + accountId).getBytes(StandardCharsets.UTF_8);
    }
}
