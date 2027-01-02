package com.instaworkflow.api.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SecretRedactorTest {

    @Test
    void redactsBareThreadsAndMetaTokenPrefixes() {
        String thaa = "THAA1234567890abcdefXYZ";
        String thq = "THQabcdef1234567890_xyz";
        String eaa = "EAA1234567890abcdefXYZ";
        String igq = "IGQ1234567890abcdefXYZ";
        String igaa = "IGAA1234567890abcdefXYZ";

        assertThat(SecretRedactor.redact("raw " + thaa + " leaked")).isEqualTo("raw [REDACTED] leaked");
        assertThat(SecretRedactor.redact("raw " + thq + " leaked")).isEqualTo("raw [REDACTED] leaked");
        assertThat(SecretRedactor.redact("raw " + eaa + " leaked")).isEqualTo("raw [REDACTED] leaked");
        assertThat(SecretRedactor.redact("raw " + igq + " leaked")).isEqualTo("raw [REDACTED] leaked");
        assertThat(SecretRedactor.redact("raw " + igaa + " leaked")).isEqualTo("raw [REDACTED] leaked");
        assertThat(SecretRedactor.redact("short THAA1234 is safe")).isEqualTo("short THAA1234 is safe");
    }
}
