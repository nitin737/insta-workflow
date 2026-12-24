package com.instaworkflow.authservice.service;

import com.instaworkflow.authservice.config.AuthProperties;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.Map;

@Service
public class JwtKeyService {

    private static final Logger log = LoggerFactory.getLogger(JwtKeyService.class);

    private final RSAKey rsaKey;
    private final JWKSet publicJwkSet;
    private final JwtEncoder jwtEncoder;
    private final JwtDecoder jwtDecoder;

    public JwtKeyService(AuthProperties authProperties) {
        String keyId = authProperties.jwt().keyId();
        String privatePem = authProperties.jwt().privateKeyPem();
        String publicPem = authProperties.jwt().publicKeyPem();

        RSAPublicKey publicKey;
        RSAPrivateKey privateKey;

        boolean hasPrivate = isPresent(privatePem);
        boolean hasPublic = isPresent(publicPem);
        if (hasPrivate != hasPublic) {
            throw new IllegalStateException("Both AUTH_JWT_PRIVATE_KEY_PEM and AUTH_JWT_PUBLIC_KEY_PEM must be set together");
        } else if (hasPrivate) {
            log.info("Loading configured RSA keypair for JWT signing (kid={})", keyId);
            publicKey = parsePublicKey(publicPem);
            privateKey = parsePrivateKey(privatePem);
            if (!publicKey.getModulus().equals(privateKey.getModulus())) {
                throw new IllegalStateException("Configured RSA public and private keys do not match");
            }
        } else {
            log.warn("No RSA keypair configured (AUTH_JWT_PRIVATE_KEY_PEM / AUTH_JWT_PUBLIC_KEY_PEM). " +
                    "Generating ephemeral 2048-bit RSA keypair (kid={}). Do NOT use ephemeral keys in production.", keyId);
            KeyPair keyPair = generateRsaKeyPair();
            publicKey = (RSAPublicKey) keyPair.getPublic();
            privateKey = (RSAPrivateKey) keyPair.getPrivate();
        }

        this.rsaKey = new RSAKey.Builder(publicKey)
                .privateKey(privateKey)
                .keyID(keyId)
                .keyUse(KeyUse.SIGNATURE)
                .build();

        this.publicJwkSet = new JWKSet(this.rsaKey.toPublicJWK());
        JWKSource<SecurityContext> jwkSource = new ImmutableJWKSet<>(new JWKSet(this.rsaKey));
        this.jwtEncoder = new NimbusJwtEncoder(jwkSource);
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(publicKey).build();
        if (isPresent(authProperties.issuer())) {
            decoder.setJwtValidator(org.springframework.security.oauth2.jwt.JwtValidators.createDefaultWithIssuer(authProperties.issuer()));
        }
        this.jwtDecoder = decoder;
    }

    public Map<String, Object> getPublicJwkSetJson() {
        return publicJwkSet.toJSONObject();
    }

    public JwtEncoder getJwtEncoder() {
        return jwtEncoder;
    }

    public JwtDecoder getJwtDecoder() {
        return jwtDecoder;
    }

    public String getKeyId() {
        return rsaKey.getKeyID();
    }

    private KeyPair generateRsaKeyPair() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException("Failed to generate RSA keypair", e);
        }
    }

    private RSAPublicKey parsePublicKey(String pem) {
        try {
            String normalized = normalizePem(pem, "PUBLIC KEY");
            byte[] decoded = Base64.getDecoder().decode(normalized);
            X509EncodedKeySpec spec = new X509EncodedKeySpec(decoded);
            return (RSAPublicKey) KeyFactory.getInstance("RSA").generatePublic(spec);
        } catch (Exception e) {
            throw new IllegalArgumentException("Failed to parse RSA public key PEM", e);
        }
    }

    private RSAPrivateKey parsePrivateKey(String pem) {
        try {
            String normalized = normalizePem(pem, "PRIVATE KEY");
            byte[] decoded = Base64.getDecoder().decode(normalized);
            PKCS8EncodedKeySpec spec = new PKCS8EncodedKeySpec(decoded);
            return (RSAPrivateKey) KeyFactory.getInstance("RSA").generatePrivate(spec);
        } catch (Exception e) {
            throw new IllegalArgumentException("Failed to parse RSA private key PEM", e);
        }
    }

    private String normalizePem(String pem, String label) {
        return pem
                .replace("\\n", "\n")
                .replace("-----BEGIN " + label + "-----", "")
                .replace("-----END " + label + "-----", "")
                .replaceAll("\\s+", "");
    }

    private boolean isPresent(String value) {
        return value != null && !value.isBlank();
    }
}
