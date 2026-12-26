package com.instaworkflow.resumeapi.exception;

public class TypstCompilationException extends RuntimeException {
    public TypstCompilationException(String message) {
        super(message);
    }

    public TypstCompilationException(String message, Throwable cause) {
        super(message, cause);
    }
}
