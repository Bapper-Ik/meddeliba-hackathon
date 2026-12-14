import type { NextConfig } from "next";

/**
 * Request bodies carry prescription photos. Amplify's SSR invocation path caps a
 * synchronous payload well below the Lambda maximum, so the app accepts 4 MB and
 * the server action limit sits just above it.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  /**
   * Amplify Hosting's SSR compute does not hand the branch's environment
   * variables to the running server, so the two values the app cannot start
   * without are baked in under separate names at build time. `lib/config.ts`
   * still prefers a real runtime value, which keeps local development and any
   * host that does inject env vars working unchanged.
   *
   * These names are deliberately different from the runtime ones: Next replaces
   * `process.env.<name>` wherever `<name>` appears in this map, so reusing the
   * runtime name would freeze the value and defeat the fallback.
   */
  env: {
    MEDDELIBA_BAKED_SESSION_SECRET: process.env.MEDDELIBA_SESSION_SECRET ?? "",
    MEDDELIBA_BAKED_ACCESS_CODE: process.env.MEDDELIBA_ACCESS_CODE ?? "",
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "5mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
