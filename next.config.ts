import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Cache Components changes Next's rendering model so that dynamic data
  // reads require explicit "use cache" directives or Suspense boundaries.
  // This project's planned architecture uses plain async Server Components
  // calling DAL functions directly (traditional dynamic rendering), so both
  // features are explicitly disabled. `partialPrefetching` also requires
  // `cacheComponents` to be enabled, so it must stay false here too.
  cacheComponents: false,
  partialPrefetching: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;