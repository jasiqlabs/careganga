/** CG-01 transport-only types. Authoritative validation and enforcement remain on the backend. */
export interface CG01SignInRequest { identifier:string; password:string; deviceLabel?:string }
export interface CG01SessionCreated { sessionToken:string; expiresAt:string; displayName:string }
export interface CG01SessionView { displayName:string; roleName:string; scope:"Foundation" }
export interface CG01SafeError { status:"error"; message:string; requestId:string }

/** CG-01 roles/permissions are server-authorized; client metadata is informational. */
export interface CG01Capability {
  key:string;businessLabel:string;group:string;assignable:boolean;sensitive:boolean;
}
export type CG01RoleAreaLevel="ORGANISATION"|"STATE"|"DISTRICT"|"SUBDIVISION"|"BLOCK";
export interface CG01RoleSummary {
  roleRef:string;name:string;description:string;colorKey:string|null;areaLevel?:CG01RoleAreaLevel;
  protected:boolean;active:boolean;revision:number;assignedCount:number;actionKeys:string[];
}
export interface CG01RoleChange {
  name:string;description:string;colorKey:string|null;actionKeys:string[];areaLevel?:CG01RoleAreaLevel;
  requestKey:string;expectedRevision?:number;
}
export interface CG01RoleChangeOutcome {roleRef:string;revision:number;message:string}
export interface CG01AuditEvent {
  eventRef:string;occurredAt:string;actorDisplay:string;actionLabel:string;
  targetDisplay:string;outcome:"Confirmed"|"Denied"|"Pending";source:"CG-01";
}

/** US-003 original Foundation-root staff identity; refs are opaque transport-only. */
export type CG01AccountStatus="ACTIVE"|"SUSPENDED"|"DEACTIVATED";
export interface CG01AccountView {
  accountRef:string;displayName:string;email:string|null;phone:string|null;status:CG01AccountStatus;
  revision:number;roleName:string|null;roleRef:string|null;roleProtected:boolean;assignedAt:string|null;createdAt?:string;
}
export interface CG01AccountList {
  accounts:CG01AccountView[];total:number;offset:number;limit:number;
  summary:{total:number;active:number;suspended:number;deactivated:number;assigned:number;newThisMonth?:number};
  filterRoles?:{value:string;label:string}[];filterRolesTruncated?:boolean;
}
export interface CG01AccountOption {value:string;label:string;context:"Foundation";areaLevel?:CG01RoleAreaLevel}
export interface CG01AccountChangeOutcome {accountRef:string;revision:number;status:string;message:string}
export interface CG01AccountCreate {
  displayName:string;mobile:string;email?:string;password:string;
  roleRef:string;requestKey:string
}
export interface CG01AccountAssignment {
  roleRef:string;expectedRevision:number;requestKey:string
}
export interface CG01AccountStatusChange {
  status:"ACTIVE"|"SUSPENDED"|"DEACTIVATED";expectedRevision:number;requestKey:string
}

/** US-004 CG-01-only protected Foundation-root security policy. */
export interface CG01SecurityPolicy {
  maxSessionAgeSeconds:number;
  idleTimeoutSeconds:number;
  failedAttemptWindowSeconds:number;
  maxFailedAttempts:number;
  rootPasswordReauthRequired:true;
  revision:number;
  updatedAt:string|null;
}
export interface CG01SecurityPolicyUpdate {
  maxSessionAgeSeconds:number;
  idleTimeoutSeconds:number;
  failedAttemptWindowSeconds:number;
  maxFailedAttempts:number;
  rootPasswordReauthRequired:true;
  expectedRevision:number;
  idempotencyKey:string;
  /** Fresh current-password proof for protected settings changes; never stored in audit. */
  currentPassword:string;
}
export interface CG01SecurityPolicyOutcome {
  status:"SAVED"|"REPLAY_CONFIRMED";
  revision:number;
}

/** CG-21 / US-001 operational settings: only actual registered keys, not auth/CMS. */
export interface CG21SettingView {
  key:"audit.default_page_size";value:number;revision:number;updatedAt:string|null;
}
export interface CG21SettingRevision {
  revision:number;value:number;changedAt:string;changedBy:string;
}
export interface CG21SettingChange {
  key:"audit.default_page_size";value:number;expectedRevision:number;
  requestKey:string;currentPassword:string;
}
export interface CG21IntegrationView {
  provider:string;purpose:string;revision:number;credentialRevision:number;
  status:"CONFIGURED_NOT_VERIFIED"|"VERIFIED"|"FAILED"|"UNAVAILABLE";
  lastCheckedAt:string|null;referencePresent:true;
}
export interface CG21IntegrationReferenceChange {
  provider:string;purpose:string;secretReference:string;
  expectedRevision:number;requestKey:string;currentPassword:string;
}
export interface CG21CommandLookup {
  status:"CONFIRMED"|"NOT_FOUND";revision:number|null;
}
export interface CG21IntegrationReadiness {
  status:"NOT_CONFIGURED"|"UNAVAILABLE"|"VERIFIED"|"FAILED";
  provider:string;purpose:string;verified:boolean;
  credentialRevision?:number;message?:string;
}

/** CG-21 / US-002 source-owned redacted audit; never a duplicate identity ledger. */
export type CG21AuditSource="CG-01"|"CG-21";
export interface CG21AuditEvent {
  eventRef:string;source:CG21AuditSource;occurredAt:string;
  actionLabel:string;actorDisplay:string;targetDisplay:string;outcome:string;
}
export interface CG21AuditPage{
  events:CG21AuditEvent[];nextCursor:string|null;
  coverage:"COMPLETE"|"PARTIAL";unavailableSources:CG21AuditSource[];
  limit:number;source:"ALL"|CG21AuditSource;from:string;to:string;
}
export interface CG21AuditDetail {
  source:CG21AuditSource;occurredAt:string;actionLabel:string;
  actorDisplay:string;targetDisplay:string;outcome:string;
}
export interface CG21AuditCsv {
  filename:string;csv:string;rows:number;coverage:"COMPLETE";truncated:boolean;
}
export interface CG21RecoveryAvailability {
  status:"AVAILABLE"|"NOT_AVAILABLE";message:string;
}
export interface CG21RecoveryOperation{
  operationRef:string;status:"REQUESTED"|"PRIVILEGED_AUTHORIZED"|"RUNNING"|
    "VERIFIED_SUCCEEDED"|"FAILED"|"UNKNOWN";
  version:number;backupReferencePresent:boolean;
  requestedAt:string;updatedAt:string;
}
export interface CG21RecoveryRequest {
  backupReference:string;expectedVersion:0;requestKey:string;currentPassword:string;
}
export interface CG21RecoveryOutcome {
  status:"NOT_AVAILABLE"|"REQUESTED"|"REPLAY_CONFIRMED";message?:string;
  operationRef?:string;version?:number;
}

/** CG-03 / US-001: only an existing CG-01 protected role-change request. */
export interface CG03Option{value:string;label:string;}
export interface CG03CaseView{
  caseRef:string;reference:string;accountName:string;roleName:string;
  status:string;revision:number;proposalRevision:number;processVersion:number;
  currentStep:number;sourceAccountAccessRevision:string;sourceRoleRevision:number;
  submittedAt:string;previousCaseRef:string|null;
}
export interface CG03CaseDetail extends CG03CaseView{
  allowedDecisions:Array<"APPROVE"|"RETURN"|"REJECT"|"FORWARD">;
  requiresCurrentPassword:boolean;
  history:Array<{action:string;remarks:string;at:string;by:string}>;
}
export interface CG03DecisionInput {
  action:"APPROVE"|"RETURN"|"REJECT"|"FORWARD";
  remarks:string;expectedRevision:number;requestKey:string;currentPassword:string;
}
export interface CG03DecisionResult {
  status:string;caseNumber:string;revision:number;
  decisionRecorded?:boolean;sourceEffect?:string;
}
export interface CG03DecisionLookup {
  status:"CONFIRMED"|"NOT_FOUND";revision:number|null;action?:string;
}
export interface CG03ProcessView{
  active:boolean;version:number;firstReviewer:string|null;
  finalReviewer:string;requiresCurrentPassword:boolean;message:string;
}
export interface CG03CreateInput{
  targetAccountRef:string;targetRoleRef:string;requestKey:string;
  previousCaseRef?:string;
}
export interface CG03CaseOutcome extends CG03CaseView{
  result:"SUBMITTED"|"PREVIOUSLY_CONFIRMED";
}
export interface CG03Lookup{
  status:"CONFIRMED"|"NOT_FOUND";case:CG03CaseView|null;
}

/** CG-03 / US-003: approval decision and actual CG-01 role effect are separate. */
export interface CG03OwnerOutcome{
  status:"PENDING_OWNER"|"OWNER_COMPLETED"|"OWNER_BLOCKED";
  attempts:number;canRetry:boolean;
}
export interface CG03OwnerRetry{
  status:"PENDING_OWNER"|"OWNER_COMPLETED"|"OWNER_BLOCKED";
}

/** CG-19 / US-001: actual private CG-03 case evidence. References are transport
 * identifiers and must never be displayed in user-facing form controls. */
export type CG19FileState=
  "INITIATED"|"UPLOAD_READY"|"VERIFYING"|"VALIDATED"|"REJECTED"|
  "UNKNOWN"|"EXPIRED"|"STORAGE_UNAVAILABLE"|"VERIFICATION_UNAVAILABLE"|
  "EXPIRED_OR_REJECTED";
export interface CG19UploadRequest {
  caseRef:string;sourceRevision:number;requestKey:string;
  mime:"application/pdf"|"image/jpeg"|"image/png"|"image/webp";
  sizeBytes:number;sha256:string;
}
export interface CG19UploadStart {
  uploadRef:string;status:CG19FileState;message:string;
  uploadUrl?:string;uploadHeaders?:Record<string,string>;expiresAt?:string;
}
export interface CG19UploadStatus {
  uploadRef:string;status:CG19FileState;fileRef:string|null;
  cleanVerified:boolean;message?:string;
}

/** CG05 US001 operational project, no public or finance claims. */
export type CG05Option={value:string;label:string};
export type CG05Project={ref:string;code:string;title:string;category:string;summary:string;description:string;status:string;priority:string;ownerRef:string;owner:string;branchRef:string|null;branch:string|null;stateRef:string|null;state:string|null;districtRef:string|null;district:string|null;departmentRef?:string|null;department?:string|null;blockRef?:string|null;block?:string|null;objectives?:string;expectedOutcomes?:string;latitude?:number|null;longitude?:number|null;location:string;fundingSource:string;plannedStart:string|null;plannedEnd:string|null;plannedBudgetMinor:string|null;progressPercent?:number|null;version:number;updatedAt:string;completedAt:string|null};
export type CG05ProjectBudgetItem={ref:string;category:string;status:string;ceilingMinor:string;periodStart:string;periodEnd:string};
export type CG05ProjectVoucherItem={ref:string;voucherNumber:string;voucherType:string;status:string;amountMinor:string;postingDate:string;payeeName:string;purpose:string};
export type CG05ProjectFinance={status:"LINKED"|"NOT_LINKED"|"RESTRICTED"|"UNAVAILABLE";linked:number|null;approved:number|null;ceilingMinor:string|null;allocatedMinor:string|null;utilizedMinor:string|null;budgets?:CG05ProjectBudgetItem[];vouchers?:CG05ProjectVoucherItem[]|null};
export type CG05ProjectDetail=CG05Project&{qr?:{token:string;matrix:boolean[][]};canManage:boolean;finance:CG05ProjectFinance;financeStatus:string;publicStatus:string;history:{action:string;priorStatus:string|null;status:string;reason:string;at:string;actor:string}[];branchHistory:{branch:string;validFrom:string;validTo:string|null}[]};
export type CG05ProjectList={filterOptions?:{owners:CG05Option[]};items:CG05Project[];finance:CG05ProjectFinance;counts:{total:number;active:number;hold:number;completed:number;cancelled:number;planned:number;plannedBudgetMinor:string};categories:{label:string;count:number}[];recent:{title:string;action:string;status:string;at:string}[];offset:number;hasMore:boolean};
export type CG05ProjectOptions={canManageFoundation:boolean;branches:CG05Option[];owners:CG05Option[];states:CG05Option[];districts:CG05Option[];blocks?:CG05Option[];departments?:CG05Option[]};
export type CG05ProjectDraft={departmentRef?:string;blockRef?:string;objectives?:string;expectedOutcomes?:string;latitude?:string;longitude?:string;code:string;title:string;category:string;summary:string;description:string;priority:string;ownerRef:string;branchRef:string;stateRef:string;districtRef:string;location:string;fundingSource:string;plannedStart:string;plannedEnd:string;plannedBudget:string;status:string};

export type CG05PublicEligibility={status:string;caseRef:string|null;caseNumber?:string;revision?:number;canReview:boolean;canWithdraw:boolean;source:{title:string;category:string;summary:string;area:string;launch:string|null;status:string;coverFileRef?:string|null;coverFileVersion?:number|null}|null};

export type CG05TaskStatus="DRAFT"|"ASSIGNED"|"IN_PROGRESS"|"COMPLETED"|"CANCELLED";
export type CG05TaskAssigneeKind="UNASSIGNED"|"ACCOUNT"|"EMPLOYEE"|"VOLUNTEER";
export type CG05Task={ref:string;code:string;projectRef:string;project:string;projectCode:string;title:string;taskType:string;description:string;taskLocation?:string;progressPercent?:number|null;priority:"LOW"|"NORMAL"|"HIGH"|"URGENT";startDate:string|null;dueDate:string|null;status:CG05TaskStatus;assigneeKind:CG05TaskAssigneeKind;assignee:string|null;location:string;branch:string|null;version:number;updatedAt:string;completedAt:string|null;overdue:boolean;assignmentCurrent:boolean;canManage?:boolean};
export type CG05TaskEvent={action:string;priorStatus?:string|null;status:string;reason:string;at:string;actor:string;assignee?:string|null};
export type CG05TaskDetail=CG05Task & {history:CG05TaskEvent[];canManage:boolean;canProgress:boolean;approvalStatus:"NOT_REQUIRED"};
export type CG05TaskList={items:CG05Task[];counts:{total:number;mine:number;completed:number;inProgress:number;overdue:number;upcoming:number;cancelled:number};statusCounts:{label:string;count:number}[];priorityCounts:{label:string;count:number}[];overdueItems:CG05Task[];recent:(CG05TaskEvent & {ref:string;code:string;title:string})[];filterOptions:{projects:{value:string;label:string}[];types:string[];assignees:string[];locations:string[]};offset:number;hasMore:boolean};
export type CG05TaskOptions={projects:{value:string;label:string}[];hasMoreProjects:boolean;assignees:{value:string;label:string;kind:"ACCOUNT"|"EMPLOYEE"|"VOLUNTEER"}[]};

export type CG05ActivityStatus="DRAFT"|"SCHEDULED"|"ONGOING"|"COMPLETED"|"CANCELLED";
export type CG05Activity={ref:string;code:string;projectRef:string|null;project:string|null;kind:"ACTIVITY"|"EVENT";title:string;category:string;activityType:string;description:string;program:string;branchRef:string|null;branch:string|null;stateRef:string|null;state:string|null;districtRef:string|null;district:string|null;blockRef?:string|null;block?:string|null;beneficiaryTarget?:number|null;beneficiariesReached?:number|null;venue:string;owner:string;ownerRef:string;ownerKind?:"STAFF"|"VOLUNTEER"|"UNASSIGNED";volunteerRef?:string|null;scheduledStart:string;scheduledEnd:string;actualStart:string|null;actualEnd:string|null;outcome:string;status:CG05ActivityStatus;version:number;updatedAt:string;ownerCurrent:boolean;scopeChanged:boolean};
export type CG05ActivityDetail=CG05Activity & {canManage:boolean;canProgress:boolean;canAttachEvidence:boolean;canReleaseEvent:boolean;history:{action:string;priorStatus:string|null;status:string;reason:string;at:string;actor:string;owner:string}[]};
export type CG05ActivityList={items:CG05Activity[];counts:{total:number;completed:number;ongoing:number;upcoming:number;cancelled:number;mine:number};categories:{label:string;count:number}[];statuses:{label:string;count:number}[];recent:{ref:string;code:string;title:string;action:string;status:string;at:string;actor:string}[];filterOptions:{projects:CG05Option[];branches:CG05Option[];categories:string[];types:string[];owners:string[];locations:string[]};offset:number;hasMore:boolean};
export type CG05ActivityOptions={projects:(CG05Option & {branchRef:string|null})[];branches:CG05Option[];canManageFoundation:boolean;selectedBranch:string|null;owners:CG05Option[];volunteers?:CG05Option[];states:CG05Option[];districts:CG05Option[];blocks?:CG05Option[]};

/** Private CG05 field visits: device data is reported provenance, not independently attested GPS. */
export type CG05VisitStatus="DRAFT"|"PLANNED"|"IN_PROGRESS"|"PENDING_PROOF"|"PENDING_APPROVAL"|"RETURNED"|"REJECTED"|"COMPLETED"|"CANCELLED";
export type CG05Visit={ref:string;code:string;projectRef:string;project:string;taskRef:string|null;task:string|null;actorRef:string;actor:string;volunteerRef:string|null;visitType:string;location:string;branchRef:string|null;branch:string|null;stateRef:string|null;state:string|null;districtRef:string|null;district:string|null;plannedAt:string;startedAt:string|null;completedAt:string|null;status:CG05VisitStatus;version:number;updatedAt:string};
export type CG05VisitCapture={kind:"CHECK_IN"|"CHECK_OUT";latitude:number|null;longitude:number|null;accuracyM:number|null;recordedAt:string;deviceRecordedAt:string|null;locationProvenance:"DEVICE_GPS"|"MANUAL_ENTERED"|"UNAVAILABLE"|"REJECTED";consentState:string};
export type CG05VisitDetail=CG05Visit&{
 beneficiarySummary?:{count:number|null;status:"AVAILABLE"|"UNAVAILABLE"};purpose:string;report:string;captures:CG05VisitCapture[];history:{kind:string;status:CG05VisitStatus;at:string;reason:string;actor:string}[];comments:{body:string;at:string;actor:string}[];assignmentCurrent:boolean;canManage:boolean;canCapture:boolean};
export type CG05VisitList={items:CG05Visit[];counts:{status:CG05VisitStatus;count:number}[];total:number;recent:{ref:string;code:string;project:string;kind:string;status:CG05VisitStatus;at:string}[];filterOptions:{projects:CG05Option[];types:string[];actors:CG05Option[];branches:CG05Option[]};offset:number;hasMore:boolean};
export type CG05VisitOptions={projects:CG05Option[];actors:CG05Option[];volunteers:(CG05Option&{accountRef:string})[];tasks:CG05Option[];states:CG05Option[];districts:CG05Option[]};
export type CG05VisitReview={allowedDecisions?:("APPROVE"|"FORWARD"|"RETURN"|"REJECT")[];requiresCurrentPassword?:boolean;currentStep?:number;totalSteps?:number;status:string;caseRef:string|null;caseNumber?:string;revision?:number;canReview:boolean;sourceVersion?:number;report?:string;locationState?:"DEVICE_REPORTED"|"UNVERIFIED_LOCATION";verifiedFileCount?:number;decisions?:{action:string;remarks:string;at:string;reviewer:string;caseNumber?:string;step?:number}[]};

export type CG05OperationsSummary={asOf:string;scope:"MINE"|"PERMITTED";sections:{source:string;metrics:{label:string;value:number|string}[]}[];restricted:string[];finance:CG05ProjectFinance|null;recent:{source:string;title:string;status:string;action:string;at:string}[]};
export type CG05OperationsExport={csv:string;rows:number;restricted:string[]};

/** CG04 US001: public plan code is an opaque selection key; never render it as a label. */
export type CG04TierStatus="DRAFT"|"ACTIVE"|"INACTIVE";
export type CG04TierCategory="ANNUAL"|"LIFETIME"|"HONORARY"|"STUDENT"|"OTHER";
export type CG04TierDuration="DAY"|"MONTH"|"YEAR"|"LIFETIME";
export type CG04TierIcon="CARD"|"STAR"|"HEART"|"CROWN"|"GRADUATION"|"SHIELD"|"USERS";
export type CG04TierColor="BLUE"|"GREEN"|"AMBER"|"PURPLE"|"TEAL"|"ROSE"|"SLATE";
export type CG04TierBenefit={title:string;description:string};
export type CG04PublicTier={planCode:string;offerRevision:number;name:string;category:CG04TierCategory;feeMinor:string;currency:"INR";durationUnit:CG04TierDuration;durationCount:number;description:string;benefits:CG04TierBenefit[];icon:CG04TierIcon;color:CG04TierColor;displayOrder:number};
export type CG04Tier=CG04PublicTier&{ref:string;version:number;status:CG04TierStatus;effectiveFrom:string};
export type CG04TierWrite=Omit<CG04PublicTier,"planCode"|"offerRevision"|"feeMinor">&{price:string;status:CG04TierStatus;requestKey:string;expectedVersion?:number};
export type CG04PublicTierPage={items:CG04PublicTier[];nextCursor:string|null};
export type CG04TierPage={items:CG04Tier[];nextCursor:string|null;counts:{total:number;active:number;draft:number;inactive:number}};
export type CG04TierResult={record:CG04Tier;replayed:boolean};

/** Authenticated own applicant draft. No public roster or payment authority. */
export type CG04ApplicationDraftWrite={requestKey:string;expectedVersion?:number;planCode:string;offerRevision:number;address:string;city:string;pinCode:string;stateRef:string;districtRef:string;branchRef?:string|null;referral?:string;consent:true};
export type CG04MemberGender="MALE"|"FEMALE"|"OTHER";
export type CG04MemberIdentityProofType="AADHAAR"|"VOTER_ID"|"PAN"|"PASSPORT"|"DRIVING_LICENCE"|"RATION_CARD"|"OTHER";
export type CG04Application={dateOfBirth?:string|null;gender?:CG04MemberGender|null;blockMunicipality?:string|null;identityProofType?:CG04MemberIdentityProofType|null;ref:string;applicationNumber:string;version:number;status:"DRAFT"|"SUBMITTED"|"RETURNED"|"REJECTED"|"APPROVED"|"CANCELLED";name:string;mobile:string;email:string|null;address:string;city:string;pinCode:string;stateRef:string;state:string;districtRef:string;district:string;branchRef:string|null;branch:string|null;referral:string;consentVersion:string;planCode:string;offerRevision:number;plan:string;feeMinor:string;currency:"INR";durationUnit:CG04TierDuration;durationCount:number;currentOffer:boolean;feeRecorded:boolean;updatedAt:string;reviewReference:string|null;reviewStatus:string|null;reviewRemarks:string|null};
export type CG04ApplicantOption={value:string;label:string};
export type CG04ApplicantOptions={contact:{name:string;mobile:string;email:string|null};branches:CG04ApplicantOption[];states:CG04ApplicantOption[];districts:CG04ApplicantOption[]};
export type CG04ApplicationResult={record:CG04Application;replayed:boolean};

export type CG04MembershipReviewSubmit={reference:string;status:string;replayed:boolean};
export type CG04MembershipEvidenceClass="MEMBER_IDENTITY_PROOF"|"MEMBER_PORTRAIT"|"MEMBER_IDENTITY_BACK";
export type CG04MembershipEvidenceFile={fileRef:string;classification:CG04MembershipEvidenceClass;mime:string;sizeBytes:number;fileVersion:number;applicationVersion:number;createdAt:string};
export type CG04MembershipEvidenceList={files:CG04MembershipEvidenceFile[];pending:{uploadRef:string;classification:CG04MembershipEvidenceClass;status:string;expiresAt:string}[]};
export type CG04MembershipEvidenceStatus={uploadRef:string;status:string;cleanVerified:boolean;fileRef?:string|null;fileVersion?:number|null;uploadUrl?:string;uploadHeaders?:Record<string,string>;expiresAt?:string};

export type CG19VolunteerCardStatus={
 cardRef:string;status:"PENDING"|"VERIFYING"|"UNKNOWN"|"ISSUED"|"REVOKED";
 revision:number;issuedAt:string|null;canDownload:boolean;canRetry:boolean;layoutVersion?:number;volunteerNumber?:string;documents?: ("CERTIFICATE"|"WELCOME")[]
};
export type CG19OwnVolunteerCards={items:CG19VolunteerCardStatus[];hasMore:boolean};
export type CG04VolunteerEvidenceClass="VOLUNTEER_IDENTITY_PROOF"|"VOLUNTEER_PORTRAIT"|"VOLUNTEER_IDENTITY_BACK"|"VOLUNTEER_PAN_FRONT"|"VOLUNTEER_PAN_BACK";
export type CG04VolunteerEvidenceFile={fileRef:string;classification:CG04VolunteerEvidenceClass;mime:string;sizeBytes:number;fileVersion:number;applicationVersion:number;createdAt:string};
export type CG04VolunteerEvidenceList={files:CG04VolunteerEvidenceFile[];pending:{uploadRef:string;classification:CG04VolunteerEvidenceClass;status:string;expiresAt:string}[]};
export type CG04VolunteerEvidenceStatus=CG04MembershipEvidenceStatus;

export type CG04MembershipPaymentStatus="NOT_DUE"|"PENDING"|"GATEWAY_CAPTURED"|"AWAITING_BANK_VERIFICATION"|"VERIFIED"|"REFUND_PENDING"|"REFUND_AWAITING_BANK_VERIFICATION"|"REFUNDED";
export type CG04MembershipCheckout={checkoutKind?:"LINK"|"ORDER";available:boolean;status:"NOT_STARTED"|"RESERVED"|"UNKNOWN"|"LINK_READY"|"CAPTURED"|"CLOSED";checkoutUrl:string|null;paymentReference:string|null;keyId?:string|null;linkId?:string|null;orderId?:string|null;amountMinor?:string|null};
export type CG04MembershipFee={feeMinor:string;currency:"INR";paymentStatus:CG04MembershipPaymentStatus;verifiedMinor:string;refundRequired:boolean;gatewayCapturedMinor?:string;gatewayPaymentReference?:string|null;gatewayCapturedAt?:string|null};
export type CG04Member={memberNumber:string;name:string;branch:string|null;plan:string;category:CG04TierCategory;feeMinor:string;currency:"INR";startsOn:string;expiresOn:string|null;status:"ACTIVE"|"EXPIRED"|"SUSPENDED"|"CANCELLED"};
export type CG04MemberProfile={member:CG04Member|null};
export type CG19MemberPackStatus={packRef:string;status:"PENDING"|"VERIFYING"|"UNKNOWN"|"ISSUED"|"REVOKED";issueRevision:number;issuedAt:string|null;canDownload:boolean;canRetry:boolean};
export type CG19OwnMemberPacks={items:CG19MemberPackStatus[];hasMore:boolean};
export type CG19MemberBrandStatus={configured:boolean;version:number;displayName?:string;signatoryName?:string};

export type CG04MemberHistory={terms:{plan:string;category:CG04TierCategory;feeMinor:string;currency:"INR";startsOn:string;expiresOn:string|null;applicationNumber:string;recordedAt:string}[];
 branches:{branch:string|null;effectiveFrom:string;effectiveTo:string|null;reason:string}[];
 termsHasMore:boolean;branchesHasMore:boolean};
export type CG04MembershipActivationResult={member:CG04Member;replayed:boolean};

export type CG04RosterRow={ref:string;reviewCaseRef?:string|null;memberNumber:string;name:string;email:string|null;mobile:string;plan:string;category:CG04TierCategory;joinedOn:string;expiresOn:string|null;status:"ACTIVE"|"EXPIRED"|"SUSPENDED"|"CANCELLED";city:string;district:string;state?:string;branch:string|null};
export type CG04RosterPage={items:CG04RosterRow[];nextCursor:string|null;hasMore:boolean;branchOptions:{value:string;label:string}[];stateOptions?:{value:string;label:string}[];overview:{total:number;active:number;expired:number;cancelled:number;suspended:number;newThisMonth?:number;byCategory:Record<string,number>;byPlan?:{name:string;count:number}[];byPlanTruncated?:boolean}};
export type CG04RosterExport={csv:string;rows:number};

/** Protected CG03 membership review. Caller must currently hold all reviewer rights. */
export type CG04ReviewPolicy={configured:boolean;version:number;replayed?:boolean};
export type CG04ReviewItem={caseRef:string;reference:string;applicationNumber?:string;name:string;mobile?:string;email?:string|null;city?:string;state?:string|null;district?:string|null;status:string;revision:number;submittedAt:string;canDecide:boolean;plan:string;category:CG04TierCategory;paymentStatus:CG04MembershipPaymentStatus};
export type CG04ReviewPage={items:CG04ReviewItem[];hasMore:boolean;offset:number;pendingStates?:{value:string;label:string}[];pendingPlans?:{name:string;count:number}[];pendingNewThisMonth?:number;overview:{total:number;pending:number;approved:number;rejected:number;today:number;averageDecisionHours:number|null}};
export type CG04ReviewCase={caseRef:string;reference:string;status:string;revision:number;canDecide:boolean;submittedAt?:string;member?:{memberRef?:string;memberNumber:string;startsOn:string;expiresOn:string|null;status:string}|null;
 source:{applicationNumber:string;name:string;mobile:string;email:string|null;dateOfBirth?:string|null;gender?:CG04MemberGender|null;blockMunicipality?:string|null;identityProofType?:CG04MemberIdentityProofType|null;address:string;city:string;pinCode:string;feeMinor:string;currency:"INR";plan:string;category:CG04TierCategory;durationUnit:CG04TierDuration;durationCount:number;branch:string|null;state:string|null;district:string|null;referral:string;consentVersion:string;consentedAt:string};fee:CG04MembershipFee;
 files:{fileRef:string;fileVersion:number;classification:string;verified:boolean}[];
 documentPack:{packRef?:string;status:"PENDING"|"VERIFYING"|"UNKNOWN"|"ISSUED"|"REVOKED";issueRevision:number;issuedAt:string|null;files:{kind:"CARD"|"CERTIFICATE"|"WELCOME";status:"PENDING"|"ISSUED"}[]}|null;
 timeline:{action:string;occurredAt:string;reviewer:string}[]};
export type CG04VolunteerAvailability="FULL_TIME"|"PART_TIME"|"WEEKENDS"|"FLEXIBLE";
export type CG04VolunteerApplication={
 ref:string;applicationNumber:string;status:"DRAFT"|"SUBMITTED"|"RETURNED"|"REJECTED"|"APPROVED"|"CANCELLED";version:number;
 firstName:string;lastName:string;dateOfBirth:string;gender:string;bloodGroup:string|null;mobile:string;email:string|null;
 address:string;city:string;village:string;pinCode:string;stateRef:string;state:string;districtRef:string;district:string;
 branchRef:string|null;branch:string|null;departmentRef:string;department:string;availability:CG04VolunteerAvailability;
 skills:string[];experience:string;referral:string;consentVersion:"VOLUNTEER_V1";submittedAt:string|null;updatedAt:string;reviewReference:string|null;reviewStatus:string|null;reviewRemarks:string|null
};
export type CG04VolunteerApplicationPage={items:CG04VolunteerApplication[]};
export type CG04VolunteerOption={value:string;label:string};
export type CG04VolunteerOptions={
 contact:{name:string;mobile:string;email:string|null};
 branches:CG04VolunteerOption[];states:CG04VolunteerOption[];districts:CG04VolunteerOption[];
 departments:CG04VolunteerOption[];availabilities:CG04VolunteerAvailability[]
};
export type CG04VolunteerProfile={volunteer:{volunteerNumber:string;name:string;branch:string|null;department:string;
 availability:CG04VolunteerAvailability;skills:string[];status:"ACTIVE"|"INACTIVE"|"SUSPENDED";joinedOn:string}|null};
export type CG04VolunteerReviewItem={caseRef:string;reference:string;status:string;revision:number;name:string;applicationNumber:string;
 department:string;availability:CG04VolunteerAvailability;submittedAt:string;canDecide:boolean;mobile?:string;state?:string;district?:string;reviewedAt?:string|null;volunteerNumber?:string|null;volunteerStatus?:"ACTIVE"|"INACTIVE"|"SUSPENDED"|null;loginConfigured?:boolean};
export type CG04VolunteerRosterItem={ref:string;volunteerNumber:string;name:string;mobile:string;email:string|null;branch:string|null;
 department:string;availability:CG04VolunteerAvailability;joinedOn:string;status:"ACTIVE"|"INACTIVE"|"SUSPENDED";city:string;district:string;skills:string[]};
export type CG04VolunteerRosterPage={items:CG04VolunteerRosterItem[];hasMore:boolean;offset:number;branchOptions:CG04VolunteerOption[];
 overview:{total:number;active:number;inactive:number;suspended:number}};
export type CG04VolunteerRosterExport={csv:string;rows:number};
export type CG04VolunteerReviewPolicy={configured:boolean;version:number;replayed?:boolean};
export type CG04VolunteerReviewPage={items:CG04VolunteerReviewItem[];hasMore:boolean;offset:number;
 stateOptions?:CG04VolunteerOption[];stateCounts?:{state:string;count:number}[];
 overview:{total:number;active:number;pending:number;rejected:number;today:number;newThisMonth?:number;approvalRate:number|null}};
export type CG04VolunteerReviewCase={caseRef:string;reference:string;status:string;revision:number;applicationNumber:string;department:string;branch:string|null;
 state?:string;district?:string;volunteerRef?:string|null;volunteerNumber?:string|null;submittedAt?:string|null;guest?:boolean;staffCreator?:string|null;
 source:Record<string,unknown>;files:{fileRef:string;fileVersion:number;classification:string;verified:boolean;reviewStatus?:"PENDING"|"VERIFIED"|"REJECTED";reviewRemarks?:string;reviewer?:string|null;reviewedAt?:string|null}[];
 notes?:{note:string;author:string;occurredAt:string}[];
 timeline:{action:string;occurredAt:string;reviewer:string}[];canDecide:boolean};
export type CG04ReviewDecisionResult={reference:string;status:string;revision:number;replayed:boolean};
