package com.instaworkflow.resumeapi.security;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;

public final class WebhookSecurityUtils {

    private static final String HMAC_SHA256 = "HmacSHA256";

    private WebhookSecurityUtils() {
    }

    /**
     * Validates that the webhook URL uses http/https and does not resolve to loopback,
     * link-local, site-local/private, or unspecified addresses (SSRF protection).
     */
    public static void validateWebhookUrl(String webhookUrl, boolean allowPrivateAddresses) {
        if (webhookUrl == null || webhookUrl.isBlank()) {
            throw new IllegalArgumentException("Webhook URL must not be blank");
        }
        URI uri;
        try {
            uri = URI.create(webhookUrl.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid webhook URL syntax");
        }

        String scheme = uri.getScheme();
        if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
            throw new IllegalArgumentException("Webhook URL must use http or https scheme");
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new IllegalArgumentException("Webhook URL must include a valid host");
        }

        if (allowPrivateAddresses) {
            return;
        }

        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);
            for (InetAddress address : addresses) {
                if (address.isAnyLocalAddress()
                        || address.isLoopbackAddress()
                        || address.isLinkLocalAddress()
                        || address.isSiteLocalAddress()
                        || address.isMulticastAddress()) {
                    throw new IllegalArgumentException("Webhook URL host resolves to a restricted IP address");
                }
            }
        } catch (UnknownHostException e) {
            throw new IllegalArgumentException("Webhook URL host could not be resolved: " + host);
        }
    }

    /**
     * Computes an HMAC-SHA256 signature formatted as "sha256=<hex>".
     */
    public static String signPayload(byte[] payload, String secret) {
        if (secret == null || secret.isBlank()) {
            return null;
        }
        try {
            Mac mac = Mac.getInstance(HMAC_SHA256);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_SHA256));
            byte[] digest = mac.doFinal(payload);
            StringBuilder hex = new StringBuilder(digest.length * 2 + 7);
            hex.append("sha256=");
            for (byte b : digest) {
                String h = Integer.toHexString(0xff & b);
                if (h.length() == 1) {
                    hex.append('0');
                }
                hex.append(h);
            }
            return hex.toString();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Failed to sign webhook payload", e);
        }
    }
}
