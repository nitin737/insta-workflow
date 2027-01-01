package com.instaworkflow.api.service;

import com.instaworkflow.api.entity.JobStatus;

public class JobConflictException extends IllegalStateException {

    private final String code;
    private final JobStatus currentStatus;

    public JobConflictException(String code, JobStatus currentStatus, String message) {
        super(message);
        this.code = code;
        this.currentStatus = currentStatus;
    }

    public String getCode() {
        return code;
    }

    public JobStatus getCurrentStatus() {
        return currentStatus;
    }
}
