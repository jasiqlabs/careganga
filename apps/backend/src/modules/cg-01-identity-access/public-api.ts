// Only this stable, CG-01-owned contract is available to later modules.
export type VerifiedFoundationActor = Readonly<{
  accountId: string;
  realmId: string;
  displayName: string;
  roleName: string;
  activeSessionId: string;
  passwordAuthenticatedAt: Date;
  /** Only returned by the membership-specific guest authorizer, never standard login. */
  membershipGuest?: true;
  /** Only returned by the volunteer-specific guest authorizer. */
  volunteerGuest?: true;
}>;
export interface IdentityAuthorization {
  verifySession(bearer: string): Promise<VerifiedFoundationActor>;
  requireAction(bearer: string, capability: string): Promise<VerifiedFoundationActor>;
}
