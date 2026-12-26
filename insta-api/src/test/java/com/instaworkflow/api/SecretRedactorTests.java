package com.instaworkflow.api;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.instaworkflow.api.service.SecretRedactor;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import static org.assertj.core.api.Assertions.assertThat;

class SecretRedactorTests {

    @Test
    void redactHandlesNullAndLeavesSafeTextUnchanged() {
        assertThat(SecretRedactor.redact(null)).isNull();
        assertThat(SecretRedactor.redact("Published media_id=12345 successfully"))
                .isEqualTo("Published media_id=12345 successfully");
    }

    @Test
    void redactScrubsAccessTokenInQueryStringsQuotesAndWhitespace() {
        String secret = "EAAGm0PX4ZCpsBA-secret-token";
        String url = "https://graph.facebook.com/v25.0/123/media?image_url=https://x/y.png&access_token=" + secret + "&fields=id";
        String json = "{\"url\":\"https://graph.facebook.com/me?access_token=" + secret + "\"}";
        String trailing = "Request failed for access_token=" + secret + " with 400";

        assertThat(SecretRedactor.redact(url))
                .isEqualTo("https://graph.facebook.com/v25.0/123/media?image_url=https://x/y.png&access_token=[REDACTED]&fields=id")
                .doesNotContain(secret);
        assertThat(SecretRedactor.redact(json))
                .isEqualTo("{\"url\":\"https://graph.facebook.com/me?access_token=[REDACTED]\"}")
                .doesNotContain(secret);
        assertThat(SecretRedactor.redact(trailing))
                .isEqualTo("Request failed for access_token=[REDACTED] with 400")
                .doesNotContain(secret);
    }

    @Test
    void redactedMessageLoggedThroughLogbackDoesNotExposeRawSecret() {
        String secret = "IGQVJ-log-leak-test-99999";
        Logger logger = (Logger) LoggerFactory.getLogger(SecretRedactorTests.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        try {
            logger.warn("Meta error: {}", SecretRedactor.redact("POST /media?access_token=" + secret + "&type=CAROUSEL"));

            assertThat(appender.list).hasSize(1);
            String logged = appender.list.get(0).getFormattedMessage();
            assertThat(logged).contains("access_token=[REDACTED]");
            assertThat(logged).doesNotContain(secret);
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }
}
