# Member and volunteer portal login management

Branch: feature/careganga-member-volunteer-login-20261201

## Source implementation

- Both roster surfaces expose a permission-aware Login switch, with the same protected reviewer routes.
- Legacy volunteer self-claim endpoints reject requests without sending OTP or issuing credentials; the public success screen directs applicants to tracking or sign-in after staff enablement.
- Existing account ownership, membership/volunteer approvals, enrollment IDs and financial history are preserved.
- Guest account conversion is limited to the original approved principal. A conflicting phone or email is rejected instead of merging identities.
- For a membership awaiting owner activation, fee and evidence verification are required before converting a guest session.
- Existing community account passwords are retained. Enabling a newly provisioned account uses the existing SMTP reset provider and optional consent-based AiSensy campaign. Re-enabling an existing account sends sign-in/reset instructions instead of disclosing its password.
- Staff, patient, unrelated and permanently deactivated accounts are not modified by this feature. A suspended account can be restored only if the portal disable audit revision still matches.
- Disable revokes password sessions and outstanding recovery challenges; membership/volunteer record status remains unchanged.
- Set CG19_AISENSY_MEMBER_LOGIN_ENABLED_CAMPAIGN and CG19_AISENSY_VOLUNTEER_LOGIN_ENABLED_CAMPAIGN to approved campaigns with two template variables (username, password or existing-password instructions). Existing WhatsApp consent and delivery configuration remain enforced. Provider acceptance is not confirmed delivery.

## QA matrix (runtime execution pending)

| Scenario | Expected |
|---|---|
| Submitted, rejected, returned application | Cannot enable login |
| Legacy volunteer claim request | 409; no OTP or credential; guest tracking remains available |
| Stale row shows disabled but another reviewer enabled | No accidental disable; desired switch state preserved |
| Approved guest member with unverified fee | No credential, checkout unchanged |
| Approved and payment-verified member guest | Original principal promoted, no duplicate account |
| Approved volunteer guest | Original principal promoted, credential and community role only |
| Conflicting mobile/email | Rejected without modifying either identity |
| Existing community account | Reused, existing password not overwritten |
| Account suspended from another admin workflow | Cannot reactivate via applicant toggle |
| Disabled previously enabled account | Existing password session revoked; subsequent login rejected |
| Re-enable portal-disabled account | Existing password works, new session required |
| Out-of-scope branch or other enrollment | Rejected |
| No reviewer permission | No command permission |
| Email/WhatsApp failure or no consent | Explicit delivery state; no secret in API or audit |
| Repeated command and simultaneous enable | No duplicate account/credential/role |
| Member/volunteer enrollment, documents, payments, referrals | No mutation by toggle except original principal conversion |
| Desktop/tablet/mobile and keyboard | Switch accessible and existing tables scroll |
| Password reset | Existing recovery flow unchanged |

Policy and mocked service lifecycle unit tests added; not executed in this remote-edit session. Build, complete regression tests, migration-level checks against a disposable database and real provider delivery must be executed before merge. No production data or secrets are used by source tests.
