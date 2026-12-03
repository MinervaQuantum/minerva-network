import type { NextConfig } from "next";

// Hosted under a path prefix (https://testnet.minervachain.org/explorer) until the explorer subdomain
// exists; NEXT_PUBLIC_BASE_PATH is empty for a root deployment.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim().replace(/\/$/, "") || "";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  basePath: basePath || undefined,
  // The API docs page reads network/docs/explorer/indexer-api.md at build time.
  outputFileTracingIncludes: { "/api": ["../../docs/explorer/**/*"] },
};

export default nextConfig;
