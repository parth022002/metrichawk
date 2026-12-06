import * as Sentry from "@sentry/nextjs";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { NextRequest } from "next/server";

export async function POST(req: NextRequest) {
  let evt;
  try {
    evt = await verifyWebhook(req);
  } catch {
    return new Response("Webhook signature verification failed", { status: 400 });
  }

  switch (evt.type) {
    case "user.created":
    case "user.updated":
    case "user.deleted":
    case "organization.created":
    case "organizationMembership.created":
    case "organizationMembership.updated":
    case "organizationMembership.deleted":
      Sentry.logger.info("Clerk webhook event verified", { event_type: evt.type });
      break;
    default:
      break;
  }

  return new Response("OK", { status: 200 });
}
