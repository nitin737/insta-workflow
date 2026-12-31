package com.instaworkflow.api.service;

/**
 * Raised when the LLM returns empty, malformed, or contract-violating output
 * after exhausting the single corrective retry (mapped to HTTP 502 Bad Gateway).
 */
public class SlideAiUpstreamException extends RuntimeException {

    public SlideAiUpstreamException(String message) {
        super(message);
    }

    public SlideAiUpstreamException(String message, Throwable cause) {
        super(message, cause);
    }
}
