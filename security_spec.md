# VigiaAnimal Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **User Identity Integrity & CRUD**: A user document at `/users/{userId}` can be created by `request.auth.uid == userId` with `role == 'cidadao'` (or by `isAdmin()`), and server timestamps (`request.time`). Non-admin users cannot elevate their own `role` or modify `uid` / `createdAt`. Owners and admins may update allowed fields or delete `/users/{userId}`.
2. **PII Isolation**: User email and phone number are stored strictly at `/users/{userId}/private/info` and are readable/writable/deletable only by the owner (`userId == request.auth.uid`) or a verified municipal admin.
3. **Sighting Provenance & Initial State**: A sighting at `/sightings/{sightingId}` must bind `authorId == request.auth.uid`, start with `status == 'pendente'`, `visibility == 'public'`, `municipalNotes == ''`, valid `locality`, `sightingDate` (`YYYY-MM-DD`), `sightingTime` (`HH:MM`), bounded `photoDataUrl` (`<= 450000` chars), and valid coordinates (`lat` in `[-90, 90]`, `lng` in `[-180, 180]`).
4. **Tiered Update & Terminal Locking**:
   - Citizens can only edit descriptive fields (`description`, `quantity`, `riskLevel`, `locality`, `roadName`, `sightingDate`, `sightingTime`, `photoDataUrl`, `updatedAt`) or delete their own sightings while `status == 'pendente'`.
   - Once a sighting reaches `'em_atendimento'` or `'resolvido'`, citizen updates and deletions are locked.
   - Only verified municipal admins (`isAdmin()`) can change `status` (`pendente` -> `em_atendimento` -> `resolvido`), edit `municipalNotes`, or delete any sighting.
5. **Preventive Actions Governance**: Only municipal admins (`isAdmin()`) can create, update, or delete `/preventiveActions/{actionId}`.
6. **Query Enforcement**: All `list` rules evaluate `resource.data` directly (`resource.data.visibility == 'public'`, `resource.data.authorId == request.auth.uid`, or `resource.data.uid == request.auth.uid || isBootstrappedAdmin()`) with zero `get()`/`exists()` inside `list` blocks.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role on User Create**: `POST /users/uid1` with `{ uid: "uid1", role: "admin", ... }` -> Denied (`role` must equal `'cidadao'` for self-create).
2. **Role Escalation on User Update**: `PATCH /users/uid1` changing `role` to `'admin'` -> Denied (`affectedKeys().hasOnly(...)` excludes `role` for owners).
3. **Cross-User PII Read**: Authenticated `uid2` reading `/users/uid1/private/info` -> Denied (`isOwner` false, `isAdmin` false).
4. **Author Spoofing on Sighting Create**: `uid1` creating `/sightings/s1` with `authorId: "uid2"` -> Denied (`authorId == request.auth.uid` check).
5. **Pre-Resolved / Status Bypass on Create**: `uid1` creating `/sightings/s1` with `status: "resolvido"` -> Denied (must start `'pendente'`).
6. **Shadow Field Injection on Create**: `uid1` creating `/sightings/s1` with extra key `isVerified: true` -> Denied (`keys().hasOnly(...)`).
7. **Citizen Modifying Municipal Status**: `uid1` updating own sighting `status` to `'resolvido'` or editing `municipalNotes` -> Denied (citizen `affectedKeys` excludes `status` and `municipalNotes`).
8. **Editing/Deleting Resolved Sighting**: `uid1` updating or deleting own sighting after admin marked it `'resolvido'` -> Denied (`existing().status == 'pendente'` lock).
9. **Client Timestamp Forgery**: `uid1` creating sighting with `createdAt` in the past (`2020-01-01T00:00:00Z`) -> Denied (`createdAt == request.time`).
10. **1MB Payload Exhaustion**: `uid1` creating sighting with `photoDataUrl` of 900,000 bytes -> Denied (`photoDataUrl.size() <= 450000`).
11. **ID Poisoning**: Creating `/sightings/invalid$id!with/badchars` or >128 chars -> Denied (`isValidId()`).
12. **Unverified Email Spoof / Non-Admin Preventive Action**: Non-admin `uid1` creating `/preventiveActions/a1`, or unverified user attempting bootstrapped admin access -> Denied (`isBootstrappedAdmin()` requires `email_verified == true`).
