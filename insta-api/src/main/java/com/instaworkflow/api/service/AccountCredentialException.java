package com.instaworkflow.api.service;

public class AccountCredentialException extends RuntimeException {

    public AccountCredentialException(String message) {
        super(SecretRedactor.redact(message));
    }

    public AccountCredentialException(String message, Throwable cause) {
        super(SecretRedactor.redact(message), cause);
    }
}
