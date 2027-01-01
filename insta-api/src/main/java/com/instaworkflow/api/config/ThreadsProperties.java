package com.instaworkflow.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "threads")
public class ThreadsProperties {

    public static final String DEFAULT_API_URL = "https://graph.threads.net/v1.0";

    private String apiUrl = DEFAULT_API_URL;
    private boolean dryRun = true;
    private int pollMaxAttempts = 10;
    private long pollIntervalMs = 1500L;
    private int videoPollMaxAttempts = 30;
    private long videoPollIntervalMs = 5000L;
    private Account account = new Account();
    private Access access = new Access();

    public String getApiUrl() {
        return apiUrl;
    }

    public void setApiUrl(String apiUrl) {
        this.apiUrl = apiUrl;
    }

    public boolean isDryRun() {
        return dryRun;
    }

    public void setDryRun(boolean dryRun) {
        this.dryRun = dryRun;
    }

    public int getPollMaxAttempts() {
        return pollMaxAttempts;
    }

    public void setPollMaxAttempts(int pollMaxAttempts) {
        this.pollMaxAttempts = pollMaxAttempts;
    }

    public long getPollIntervalMs() {
        return pollIntervalMs;
    }

    public void setPollIntervalMs(long pollIntervalMs) {
        this.pollIntervalMs = pollIntervalMs;
    }

    public int getVideoPollMaxAttempts() {
        return videoPollMaxAttempts;
    }

    public void setVideoPollMaxAttempts(int videoPollMaxAttempts) {
        this.videoPollMaxAttempts = videoPollMaxAttempts;
    }

    public long getVideoPollIntervalMs() {
        return videoPollIntervalMs;
    }

    public void setVideoPollIntervalMs(long videoPollIntervalMs) {
        this.videoPollIntervalMs = videoPollIntervalMs;
    }

    public Account getAccount() {
        return account;
    }

    public void setAccount(Account account) {
        this.account = account;
    }

    public Access getAccess() {
        return access;
    }

    public void setAccess(Access access) {
        this.access = access;
    }

    public static class Account {
        private String id;

        public String getId() {
            return id;
        }

        public void setId(String id) {
            this.id = id;
        }
    }

    public static class Access {
        private String token;

        public String getToken() {
            return token;
        }

        public void setToken(String token) {
            this.token = token;
        }
    }
}
