---
ticket: "1"
status: done
commit: 7c66ad4b980a1191a710416a808ab92d3c5b2550
baseline_revision: 979971356db5de042600f928e1c87e9f744af169
---

# Result — Story 1: Threads account registry and dry-run/live media publishing

Implemented in commit `7c66ad4` (`feat(insta-api): add Threads account registry, media publishing, and auto-queue support`).

## Delivered

- Additive migration `insta-api/src/main/resources/db/migration/V9__threads_publishing.sql`.
- `ThreadsProperties`, `ThreadsTokenCryptoService`, `ThreadsCredentialResolver`, `ThreadsAccount`, `ThreadsAccountRepository`, `ThreadsAccountService`, `ThreadsAccountController`.
- `ThreadsPublishStatus`, `ThreadsTextHelper`, `ThreadsPublisherService`, `ThreadsPublishController`.
- `PublisherScheduler`, `JobRecoveryService`, `AccountExpiryMonitor`, and `NotificationService` Threads hooks.
- Documentation & env: `docs/threads-publishing-setup.md` and `.env.example`.
- Tests: `ThreadsPublisherServiceTest`, `ThreadsTextHelperTest`, `ThreadsTokenCryptoServiceTest`.

## Verification & AC Proof

| ID | Evidence |
| --- | --- |
| OKR-1 / REQ-01..REQ-07 | Backfilled from commit `7c66ad4`; verified in Story 2 full `insta-api` offline test run. |
