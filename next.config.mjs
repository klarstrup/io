/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    turbopackRustReactCompiler: true,
    turbopackGc: true,
    turbopackLazyDynamicImports: true,
    turbopackPluginRuntimeStrategy: "workerThreads",
    turbopackChunking: {
      generateComponentChunks: true,
    },
  },
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  logging: { fetches: { fullUrl: true } },
  reactStrictMode: true,
  typedRoutes: true,
  typescript: { ignoreBuildErrors: true },
  staticPageGenerationTimeout: 600,
  rewrites: () => [{ source: "/cv", destination: "/cv.pdf" }],
  headers: () => [
    {
      // public/serwist/sw.js controls the whole site, and browsers must always
      // check it for updates
      source: "/serwist/sw.js",
      headers: [
        { key: "Service-Worker-Allowed", value: "/" },
        { key: "Cache-Control", value: "no-cache" },
      ],
    },
  ],
  redirects: () => [{ source: "/", destination: "/diary", permanent: false }],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "shared.fastly.steamstatic.com" },
      { protocol: "https", hostname: "shared.akamai.steamstatic.com" },
    ],
  },
};

export default nextConfig;
