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
                if (isRestrictedAddress(address)) {
                    throw new IllegalArgumentException("Webhook URL host resolves to a restricted IP address");
                }
            }
        } catch (UnknownHostException e) {
            throw new IllegalArgumentException("Webhook URL host could not be resolved");
        }
    }

    private static boolean isRestrictedAddress(InetAddress address) {
        if (address.isAnyLocalAddress()
                || address.isLoopbackAddress()
                || address.isLinkLocalAddress()
                || address.isSiteLocalAddress()
                || address.isMulticastAddress()) {
            return true;
        }
        byte[] bytes = address.getAddress();
        if (bytes.length == 4) {
            int b0 = bytes[0] & 0xFF;
            int b1 = bytes[1] & 0xFF;
            // 100.64.0.0/10 (CGNAT)
            if (b0 == 100 && b1 >= 64 && b1 <= 127) return true;
            // 192.0.2.0/24 (TEST-NET-1), 198.18.0.0/15 (benchmark), 240.0.0.0/4 (reserved/broadcast)
            if (b0 == 192 && b1 == 0 && (bytes[2] & 0xFF) == 2) return true;
            if (b0 == 198 && (b1 == 18 || b1 == 19)) return true;
            if (b0 >= 240) return true;
        } else if (bytes.length == 16) {
            int b0 = bytes[0] & 0xFF;
            // fc00::/7 (IPv6 Unique Local Address, includes fd00::/8)
            if ((b0 & 0xFE) == 0xFC) return true;
        }
        return false;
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
