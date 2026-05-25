---
inclusion: fileMatch
fileMatchPattern: "**/services/storage*"
---

# Database Migration Safety Rules

When modifying the storage layer or adding database migrations, follow these rules strictly:

## Never Delete User Data

- **NEVER** use `deleteObjectStore`, `localStorage.removeItem`, or `store.clear()` on stores containing user data (plans, planEntries, activities, surveys, weeklyNotes, healthEntries, adjustments).
- If a schema change requires restructuring data, **migrate it in place** — transform the existing records rather than deleting and regenerating.

## Migration Pattern

1. **Schema upgrades** (in the `upgrade` callback of `openDB`) should only create/modify object stores and indexes. They must NOT delete or clear data.
2. **Data migrations** run post-upgrade via `runDataMigrations()`. They:
   - Are tracked by a version number in the `metadata` store (`data-migration-version` key)
   - Are idempotent (safe to run multiple times)
   - Back up affected data to a metadata key before transforming
   - Catch errors gracefully — if migration fails, data stays untouched
3. The localStorage fallback mirrors the same pattern with a `training-plan-schema-version` key.

## Before Any Migration

- Back up the data being transformed (store a JSON snapshot in the `metadata` store under a `backup-pre-migration-N` key)
- Preserve all user-entered data: session completion state, custom sessions, recorded activities, notes
- Only modify structural/computed fields (like week boundaries), never user content

## Export Function

The `exportAllData()` method on `StorageService` produces a full JSON backup of all stores. This can be triggered by the user before risky operations.

## Testing Migrations

- Test with existing data to verify nothing is lost
- Verify idempotency: running the migration twice should produce the same result
- Verify graceful failure: if the migration throws, the original data should remain intact
