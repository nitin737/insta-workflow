package com.instaworkflow.api.service;

public class VideoRendererUnavailableException extends RuntimeException {
    public VideoRendererUnavailableException(String message) {
        super(message);
    }

    public VideoRendererUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
