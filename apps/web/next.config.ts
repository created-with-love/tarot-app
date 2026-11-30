import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const isDev = process.env.NODE_ENV !== 'production';

/**
 * Content Security Policy. Only the third parties we actually embed are allowed:
 * Google Identity Services (sign-in button) and Cloudflare Turnstile (bot check),
 * plus Sentry's ingest endpoint for error reports.
 * Scripts keep 'unsafe-inline' because Next.js injects inline bootstrap scripts
 * (a nonce-based CSP would force every page to render dynamically).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://accounts.google.com/gsi/client https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "font-src 'self'",
  `connect-src 'self' https://accounts.google.com/gsi/ https://*.ingest.sentry.io https://*.ingest.de.sentry.io${isDev ? ' ws:' : ''}`,
  'frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Microphone is used by voice input; everything else is off.
  { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()' },
  // Google's sign-in popup needs to talk back to this window.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Fonts read from disk by the Open Graph image route.
  outputFileTracingIncludes: { '/s/[shareId]/opengraph-image': ['./assets/og-fonts/**'] },
  // Proxy the Nest API under our own origin: auth cookies stay first-party, no CORS.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  compress: false, // don't buffer Server-Sent Events from the API
};

export default nextConfig;
