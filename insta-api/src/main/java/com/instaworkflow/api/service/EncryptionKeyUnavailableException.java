package com.instaworkflow.api.service;

public class EncryptionKeyUnavailableException extends RuntimeException {

    public EncryptionKeyUnavailableException(String message) {
        super(message);
    }
}
