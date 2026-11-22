# Vardaan Health — Security Specification (Phase 0)

## 1. Data Invariants
1. **No Self-Assigned Admin or Auto-Approved Partners**: A non-admin user creating `/users/{uid}` can ONLY set `role: 'customer'` (`approvalStatus: 'approved'`) OR `role` in `['health_partner', 'delivery_partner', 'doctor']` with `approvalStatus: 'pending'`.
2. **Mandatory Credentials**: Doctors and Health Partners MUST provide a non-empty `registrationNumber` and certificate photo reference; Delivery Partners MUST provide a non-empty `drivingLicenseNumber` and license photo reference.
3. **Admin Exclusive Governance**: Only a verified Admin (`isAdmin()`) can change `approvalStatus` (`approved`, `rejected`, `terminated`) or terminate any partner at any time.
4. **Immediate Termination Lockout**: A user whose `approvalStatus == 'terminated'` or `'pending'` or `'rejected'` is strictly blocked from updating assigned service requests.
5. **PII Isolation**: `/users/{userId}` documents contain phone numbers, emails, and medical/driving credentials and can ONLY be read by `isOwner(userId)` or `isAdmin()`.
6. **Service Request Integrity**: Customers can only create requests with `customerId == request.auth.uid`, `status == 'requested'`, and `slaMinutes == 60`. Terminal states (`completed`, `cancelled`) cannot be mutated by non-admins.
7. **Temporal & Schema Integrity**: `createdAt == request.time` on create (immutable thereafter), `updatedAt == request.time` on create/update, strict key allowlists (`hasAll` + `hasOnly`), and mandatory `.size()` caps on every string.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/users/{uid}` with `role: "admin"`.
2. **Self-Approval Bypass**: Creating `/users/{uid}` with `role: "doctor", approvalStatus: "approved"`.
3. **Shadow Field Injection**: Creating `/users/{uid}` with extra ghost field `isSuperAdmin: true`.
4. **Partner Role Mutation**: Updating own `/users/{uid}` to change `approvalStatus` from `"pending"` to `"approved"`.
5. **Email Spoofing**: Unverified email token (`email_verified: false`) matching admin email trying to approve a partner.
6. **PII Blanket Read**: Customer A reading `/users/{customerB}` or listing `/users`.
7. **Terminated Partner Takeover**: A partner with `approvalStatus: "terminated"` attempting to update a `/serviceRequests/{id}` status.
8. **Customer Spoofing**: Customer A creating a `/serviceRequests/{id}` with `customerId: "victimUid"`.
9. **Terminal State Re-Open**: Non-admin attempting to update a `/serviceRequests/{id}` already in `status: "completed"`.
10. **ID Poisoning**: Writing to `/serviceRequests/invalid$id..with..spaces` or >128 chars.
11. **Timestamp Forgery**: Creating a `/serviceRequests/{id}` with client-backdated `createdAt` instead of `request.time`.
12. **Blanket List Scraping**: Non-admin attempting an unrestricted `list` on `/serviceRequests` owned by other customers.
