# Resume API Authentication & API Key Setup

This document explains how API key authentication works in `resume-api` and how to provision an API key for local or production use.

---

## How Authentication Works

- **Security Configuration** (`resume-api/src/main/java/com/instaworkflow/resumeapi/config/SecurityConfig.java`):
  - Public endpoints (`.permitAll()`):
    - `GET /actuator/health`
    - `GET /api/v1/resumes/schema`
    - `GET /api/v1/templates`
  - All other endpoints require authentication (`.anyRequest().authenticated()`).
- **Filter Behavior** (`resume-api/src/main/java/com/instaworkflow/resumeapi/security/ApiKeyAuthenticationFilter.java`):
  - Reads the `X-API-KEY` request header.
  - **Missing or blank `X-API-KEY`**: The filter passes the request along without setting an `Authentication` in `SecurityContextHolder`, so Spring Security rejects protected endpoints with **`403 Forbidden`**.
  - **Invalid `X-API-KEY`**: The filter immediately returns **`401 Unauthorized`** (`Invalid API Key`).
  - **Valid `X-API-KEY`**: The filter computes the lowercase hexadecimal **SHA-256** hash of the header value and looks up a matching `Tenant` via `TenantRepository.findByApiKeyHash(apiKeyHash)` (`tenants.api_key_hash`).

---

## Provisioning an API Key

There is currently no self-service registration endpoint or default seed tenant. To create a tenant and API key, insert a row directly into the `tenants` table in PostgreSQL (configured in `resume-api/src/main/resources/application.yml`).

### 1. Generate a Raw API Key and SHA-256 Hash

Choose or generate a secret API key (for example, `dev-api-key-123`) and compute its lowercase SHA-256 hex digest:

**PowerShell (Windows):**
```powershell
$rawKey = "dev-api-key-123"
$bytes = [System.Text.Encoding]::UTF8.GetBytes($rawKey)
$hash = ([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString("x2") }) -join ""
$hash
```

**Bash (Linux / macOS):**
```bash
echo -n "dev-api-key-123" | sha256sum
```

### 2. Insert the Tenant into PostgreSQL

Run the following SQL against your configured PostgreSQL database (`tenants` table defined in `resume-api/src/main/java/com/instaworkflow/resumeapi/model/Tenant.java`):

```sql
INSERT INTO tenants (name, api_key_hash, tier, created_at)
VALUES ('local-dev', '<paste-sha256-hex-hash-here>', 'free', NOW());
```

### 3. Call Protected Endpoints

Pass the **raw** (unhashed) API key in the `X-API-KEY` header:

**Bash:**
```bash
curl -X POST "http://localhost:8080/api/v1/resumes" \
  -H "Content-Type: application/json" \
  -H "X-API-KEY: dev-api-key-123" \
  -d '{ ... }'
```

**PowerShell (Windows):**
```powershell
curl.exe -X POST "http://localhost:8080/api/v1/resumes" `
  -H "Content-Type: application/json" `
  -H "X-API-KEY: dev-api-key-123" `
  -d "{ ... }"
```
