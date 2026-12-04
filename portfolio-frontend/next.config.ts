import type { NextConfig } from "next";

const POSTHOG_HOST = "https://eu.i.posthog.com";
const POSTHOG_ASSETS_HOST = "https://eu-assets.i.posthog.com";

const nextConfig: NextConfig = {
  // Builds a self-contained server in .next/standalone with only the files it
  // needs, so the Docker image doesn't carry all of node_modules.
  output: "standalone",

  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.prismic.io" }],
  },

  // Send PostHog traffic through romori.dev/ingest, so ad blockers that block
  // posthog.com don't hide visitors.
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: `${POSTHOG_ASSETS_HOST}/static/:path*`,
      },
      {
        source: "/ingest/:path*",
        destination: `${POSTHOG_HOST}/:path*`,
      },
    ];
  },

  // PostHog's API paths end with a slash; don't redirect them away.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
