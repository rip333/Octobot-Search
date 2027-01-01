/**
 * Baseline headers for every response. A full Content Security Policy needs its
 * own inventory of script, style, image, and connection sources first;
 * `frame-ancestors` restricts framing only.
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Other sites see the origin only, never a search URL.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(), payment=(), usb=()' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Started from `e:\` instead of `E:\`, Node loads external packages through a
  // second path and gets a second React. Bundling them keeps one copy.
  bundlePagesRouterDependencies: true,
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  images: {
    unoptimized: true,
    // Cerebro art uses our same-origin cache endpoint; Merlin stays direct.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'mc4db.merlindumesnil.net',
        pathname: '/bundles/**',
      },
      {
        protocol: 'https',
        hostname: 'db.merlindumesnil.net',
        pathname: '/bundles/**',
      },
    ],
  },
};

module.exports = nextConfig;
