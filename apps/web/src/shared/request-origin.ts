import type { NextRequest } from "next/server";

function firstHeader(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

export function isAllowedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (origin === request.nextUrl.origin) return true;
  const forwardedHost = firstHeader(request.headers.get("x-forwarded-host"));
  const host = forwardedHost ?? firstHeader(request.headers.get("host"));
  const proto = firstHeader(request.headers.get("x-forwarded-proto")) ?? "https";
  if (host) {
    if (
      origin === `${proto}://${host}` ||
      origin === `https://${host}` ||
      origin === `http://${host}`
    ) {
      return true;
    }
  }
  const publicOrigin = process.env.PUBLIC_SITE_ORIGIN?.replace(/\/$/, "");
  if (publicOrigin && origin === publicOrigin) return true;
  return false;
}
