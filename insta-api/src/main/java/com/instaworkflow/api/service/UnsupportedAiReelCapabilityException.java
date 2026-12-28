package com.instaworkflow.api.service;

public class UnsupportedAiReelCapabilityException extends RuntimeException {
    private final String code;

    public UnsupportedAiReelCapabilityException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
