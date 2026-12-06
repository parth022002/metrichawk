import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    release: process.env.VERCEL_GIT_COMMIT_SHA ?? "metrichawk-web@0.1.0",
    tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.2,
    dataCollection: {
      userInfo: false,
    },
    beforeSend(event) {
      if (event.user) delete event.user;
      return event;
    },
  });
}
