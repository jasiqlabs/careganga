import { BadRequestException, ConflictException } from "@nestjs/common";

/** Portal credential issuance is separate from enrollment and payment activation. */
export function assertPortalLoginApproval(caseStatus: string, applicationStatus: string): void {
  const approved =
    (caseStatus === "PENDING_OWNER" && applicationStatus === "SUBMITTED") ||
    (caseStatus === "OWNER_COMPLETED" && applicationStatus === "APPROVED");
  if (!approved) {
    throw new ConflictException("Login access can only be managed after the application is approved.");
  }
}

export function parsePortalLoginCommand(raw: unknown): { enabled: boolean } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new BadRequestException("Choose whether to enable or disable login.");
  }
  const input = raw as Record<string, unknown>;
  if (Object.keys(input).length !== 1 || typeof input.enabled !== "boolean") {
    throw new BadRequestException("Choose whether to enable or disable login.");
  }
  return { enabled: input.enabled };
}
