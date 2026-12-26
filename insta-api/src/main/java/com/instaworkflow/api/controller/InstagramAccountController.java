package com.instaworkflow.api.controller;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.instaworkflow.api.dto.CreateInstagramAccountRequest;
import com.instaworkflow.api.dto.InstagramAccountResponse;
import com.instaworkflow.api.service.EncryptionKeyUnavailableException;
import com.instaworkflow.api.service.InstagramAccountService;
import com.instaworkflow.api.service.SecretRedactor;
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
@RequestMapping("/api/v1/instagram-accounts")
public class InstagramAccountController {

    private final InstagramAccountService accountService;
    private final ObjectMapper objectMapper = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public InstagramAccountController(InstagramAccountService accountService) {
        this.accountService = accountService;
    }

    @GetMapping
    public List<InstagramAccountResponse> listAccounts() {
        return accountService.listAccounts();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getAccount(@PathVariable UUID id) {
        return accountService.getAccount(id)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> errorResponse(HttpStatus.NOT_FOUND, "Instagram account '" + id + "' was not found."));
    }

    @PostMapping
    public ResponseEntity<InstagramAccountResponse> createAccount(
            @RequestBody(required = false) CreateInstagramAccountRequest request) {
        InstagramAccountResponse created = accountService.createAccount(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{id}")
    public ResponseEntity<InstagramAccountResponse> patchAccount(
            @PathVariable UUID id,
            @RequestBody(required = false) String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            throw new InstagramAccountService.BadRequestException("Request body is required.");
        }
        final JsonNode root;
        try {
            root = objectMapper.readTree(rawBody);
        } catch (Exception ex) {
            throw new InstagramAccountService.BadRequestException("Invalid JSON request body.");
        }
        return ResponseEntity.ok(accountService.patchAccount(id, root));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteAccount(@PathVariable UUID id) {
        accountService.deleteAccount(id);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(InstagramAccountService.BadRequestException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(InstagramAccountService.BadRequestException ex) {
        return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(InstagramAccountService.NotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(InstagramAccountService.NotFoundException ex) {
        return errorResponse(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(InstagramAccountService.ConflictException.class)
    public ResponseEntity<Map<String, String>> handleConflict(InstagramAccountService.ConflictException ex) {
        return errorResponse(HttpStatus.CONFLICT, ex.getMessage());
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
