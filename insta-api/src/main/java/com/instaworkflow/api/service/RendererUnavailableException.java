package com.instaworkflow.api.service;

public class RendererUnavailableException extends RuntimeException {
    public RendererUnavailableException(String message) {
        super(message);
    }

    public RendererUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
