package com.instaworkflow.api.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CreateThreadsAccountRequest;
import com.instaworkflow.api.dto.ThreadsAccountResponse;
import com.instaworkflow.api.service.EncryptionKeyUnavailableException;
import com.instaworkflow.api.service.SecretRedactor;
import com.instaworkflow.api.service.ThreadsAccountService;
import com.instaworkflow.api.service.ThreadsPublishingLimitService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api/v1/threads-accounts")
public class ThreadsAccountController {

    private final ThreadsAccountService accountService;
    private final ThreadsPublishingLimitService publishingLimitService;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public ThreadsAccountController(
            ThreadsAccountService accountService,
            ThreadsPublishingLimitService publishingLimitService) {
        this.accountService = accountService;
        this.publishingLimitService = publishingLimitService;
    }

    @GetMapping
    public List<ThreadsAccountResponse> listAccounts() {
        return accountService.listAccounts();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getAccount(@PathVariable UUID id) {
        return accountService.getAccount(id)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> errorResponse(HttpStatus.NOT_FOUND, "Threads account '" + id + "' was not found."));
    }

    @PostMapping
    public ResponseEntity<ThreadsAccountResponse> createAccount(
            @RequestBody(required = false) CreateThreadsAccountRequest request) {
        ThreadsAccountResponse created = accountService.createAccount(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{id}")
    public ResponseEntity<ThreadsAccountResponse> patchAccount(
            @PathVariable UUID id,
            @RequestBody(required = false) String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            throw new ThreadsAccountService.BadRequestException("Request body is required.");
        }
        final JsonNode root;
        try {
            root = objectMapper.readTree(rawBody);
        } catch (Exception ex) {
            throw new ThreadsAccountService.BadRequestException("Invalid JSON request body.");
        }
        return ResponseEntity.ok(accountService.patchAccount(id, root));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteAccount(@PathVariable UUID id) {
        accountService.deleteAccount(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/publishing-limit")
    public ResponseEntity<ThreadsPublishingLimitService.PublishingLimitResponse> getPublishingLimit(
            @PathVariable UUID id) {
        return ResponseEntity.ok(publishingLimitService.getPublishingLimit(id));
    }

    @ExceptionHandler(ThreadsAccountService.BadRequestException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(ThreadsAccountService.BadRequestException ex) {
        return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(ThreadsAccountService.NotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(ThreadsAccountService.NotFoundException ex) {
        return errorResponse(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(ThreadsAccountService.ConflictException.class)
    public ResponseEntity<Map<String, String>> handleConflict(ThreadsAccountService.ConflictException ex) {
        return errorResponse(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(ThreadsPublishingLimitService.UpstreamThreadsException.class)
    public ResponseEntity<Map<String, String>> handleUpstreamThreads(
            ThreadsPublishingLimitService.UpstreamThreadsException ex) {
        return errorResponse(HttpStatus.BAD_GATEWAY, ex.getMessage());
    }

    @ExceptionHandler(EncryptionKeyUnavailableException.class)
    public ResponseEntity<Map<String, String>> handleEncryptionUnavailable(EncryptionKeyUnavailableException ex) {
        return errorResponse(HttpStatus.SERVICE_UNAVAILABLE, ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        String name = ex.getName() != null ? ex.getName() : "parameter";
        String value = ex.getValue() != null ? String.valueOf(ex.getValue()) : "null";
        return errorResponse(HttpStatus.BAD_REQUEST, "Invalid '" + name + "' value '" + value + "'.");
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadableBody() {
        return errorResponse(HttpStatus.BAD_REQUEST, "Invalid JSON request body.");
    }

    private static ResponseEntity<Map<String, String>> errorResponse(HttpStatus status, String message) {
        String safeMessage = message != null ? SecretRedactor.redact(message) : status.getReasonPhrase();
        return ResponseEntity.status(status).body(Map.of("error", safeMessage));
    }
}
