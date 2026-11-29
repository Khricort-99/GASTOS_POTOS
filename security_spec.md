# Security Specification — Dúo (Finanzas en Pareja)

## 1. Data Invariants

1. **Private User Profile Isolation**: A document at `/users/{userId}` can ONLY be read, created, or updated by `request.auth.uid == userId` with `email_verified == true`. Listing `/users` is forbidden.
2. **Master Gate Membership**: Every document inside `/households/{householdId}/expenses/{expenseId}` and `/households/{householdId}/payments/{paymentId}` can ONLY be accessed if the authenticated, verified user has an active membership document at `/households/{householdId}/members/{request.auth.uid}`. Revoking membership immediately revokes all access.
3. **No Household/Invite Enumeration**: `allow list` is explicitly denied (`false`) on `/users`, `/households`, and `/inviteCodes`. Partners join exclusively via exact 8-character invite code lookup (`get` on `/inviteCodes/{code}`).
4. **Verified Invite Code Gate**: A user can only create a `partner` membership at `/households/{householdId}/members/{uid}` if `uid == request.auth.uid`, `role == 'partner'`, and `inviteCodeUsed` matches an existing `/inviteCodes/{code}` document pointing to the exact same `householdId`.
5. **Orphan Payment Prevention**: Creating a `/households/{householdId}/payments/{paymentId}` document requires that the referenced `expenseId` exists (or is created in the same batch via `existsAfter`) in `/households/{householdId}/expenses/{expenseId}`.
6. **Strict Schema & No Ghost Fields**: Every `create` enforces `hasAll` + `hasOnly` and every `update` wraps `isValid[Entity](incoming())` AND `affectedKeys().hasOnly([...])`.
7. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain strictly immutable on update. `updatedAt` must equal `request.time` on create and update. `ownerId`, `createdBy`, `householdId`, and `id` are immutable.
8. **Monetary & String Bounds**: Every string field enforces `.size()` limits matching `firebase-blueprint.json`; amounts are finite non-negative numbers bounded to prevent overflow (`<= 1000000000000`), and `installmentCount` is between `1` and `60`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Operation | Expected Result |
|---|---------------|-------------|-------------------------------|-----------------|
| 1 | **Identity Spoofing (Creator)** | `/households/{hid}/expenses/{eid}` (create) | `createdBy: "victim_uid"` while authenticated as `attacker_uid` | `PERMISSION_DENIED` |
| 2 | **Shadow / Ghost Field Injection** | `/households/{hid}/expenses/{eid}` (create) | Valid expense + `"isAdmin": true` | `PERMISSION_DENIED` |
| 3 | **Unverified Email Bypass** | `/users/{uid}` (create) | Authenticated user with `email_verified: false` | `PERMISSION_DENIED` |
| 4 | **PII / Profile Cross-Read** | `/users/{otherUid}` (get) | Authenticated user reading another user's `/users/{otherUid}` | `PERMISSION_DENIED` |
| 5 | **ID Poisoning (Resource Exhaustion)** | `/households/{hid}/expenses/{200charId}` (create) | Document ID exceeding 128 chars or containing `$` / spaces | `PERMISSION_DENIED` |
| 6 | **Oversized String DoW** | `/households/{hid}/expenses/{eid}` (create) | `title` with 5,000 characters (`> 120` maxLength) | `PERMISSION_DENIED` |
| 7 | **Value Poisoning on Allowed Update Key** | `/households/{hid}/expenses/{eid}` (update) | Updating `elPaidAmount` to `"hacked"` (string) or `-500` (negative) | `PERMISSION_DENIED` |
| 8 | **Immutable Field Tampering** | `/households/{hid}/expenses/{eid}` (update) | Changing `totalAmount` or `createdBy` or `createdAt` during a payment update | `PERMISSION_DENIED` |
| 9 | **Fake Client Timestamp** | `/households/{hid}/payments/{pid}` (create) | Setting `createdAt` to a backdated timestamp (`!= request.time`) | `PERMISSION_DENIED` |
| 10 | **Orphan Payment Injection** | `/households/{hid}/payments/{pid}` (create) | `expenseId: "nonexistent_exp_999"` not in household expenses | `PERMISSION_DENIED` |
| 11 | **Unauthorized Household Join** | `/households/{hid}/members/{attackerUid}` (create) | Setting `role: "owner"` or providing forged `inviteCodeUsed: "FAKE0000"` | `PERMISSION_DENIED` |
| 12 | **Cross-Household List Scraping** | `/households/{victimHid}/expenses` (list) | Non-member listing expenses of another couple's household | `PERMISSION_DENIED` |
