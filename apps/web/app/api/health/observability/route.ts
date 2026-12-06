import { NextResponse } from "next/server";

export async function GET() {
  const hasPublicDsn = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);
  const hasServerDsn = Boolean(process.env.SENTRY_DSN);
  return NextResponse.json({
    service: "metrichawk-frontend",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    release: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "metrichawk-web@0.1.0",
    sentry_enabled: hasPublicDsn || hasServerDsn,
    pii_scrubbing: "strict_enabled",
  });
}
