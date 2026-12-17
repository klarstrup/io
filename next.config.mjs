/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    turbopackRustReactCompiler: true,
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
  redirects: () => [
    { source: "/", destination: "/diary", permanent: false },
    {
      source: "/user/workout-schedules",
      destination: "/user/goals",
      permanent: false,
    },
  ],
  turbopack: {
    rules: {
      // Imported as just their URLs. As images they'd each come with a blurred
      // placeholder, which there's no use for, in the pages' JavaScript
      "**/components/weather-icons/*.png": { type: "asset" },
      "**/components/source-icons/*.webp": { type: "asset" },
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "shared.fastly.steamstatic.com" },
      { protocol: "https", hostname: "shared.akamai.steamstatic.com" },
    ],
  },
  agentRules: false,
};

export default nextConfig;
