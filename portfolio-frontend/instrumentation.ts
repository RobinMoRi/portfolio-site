import type { Instrumentation } from "next";

// Runs on the Next.js server. Errors while a page is rendered or refreshed,
// such as Prismic failing, go to PostHog's error tracking. The browser side
// is in instrumentation-client.ts.

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportServerError } = await import("./lib/serverAnalytics");
  reportServerError(error, {
    // Without the query string, which can carry visitors' input.
    path: request.path.split("?")[0],
    method: request.method,
    route: context.routePath,
    route_type: context.routeType,
    render_source: context.renderSource,
    revalidate_reason: context.revalidateReason ?? null,
  });
};
