package com.instaworkflow.api.controller;

import com.instaworkflow.api.service.AiQuotaExceededException;
import com.instaworkflow.api.service.SecretRedactor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.Map;

@RestControllerAdvice(assignableTypes = {
        GenerationController.class,
        SlideAiController.class,
        AutoQueueController.class,
        ThreadsAutoQueueController.class
})
public class GenerationControllerAdvice {

    @ExceptionHandler(AiQuotaExceededException.class)
    public ResponseEntity<Map<String, Object>> handleAiQuotaExceeded(AiQuotaExceededException ex) {
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS);
        if (ex.getRetryAfterSeconds() != null) {
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.getRetryAfterSeconds()));
        }
        return builder.body(ex.toResponseBody());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        String name = ex.getName() != null ? ex.getName() : "parameter";
        String value = ex.getValue() != null ? String.valueOf(ex.getValue()) : "null";
        return ResponseEntity.badRequest()
                .body(Map.of("error", SecretRedactor.redact("Invalid '" + name + "' value '" + value + "'.")));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadableBody(HttpMessageNotReadableException ex) {
        String detail = ex.getMostSpecificCause() != null && ex.getMostSpecificCause().getMessage() != null
                ? ex.getMostSpecificCause().getMessage()
                : "Malformed JSON request body.";
        if (detail.contains("slideCount")) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Invalid 'slideCount' value in request body."));
        }
        return ResponseEntity.badRequest()
                .body(Map.of("error", SecretRedactor.redact("Invalid request body: " + detail)));
    }
}
