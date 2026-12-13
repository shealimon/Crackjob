import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const websiteRoot = path.dirname(fileURLToPath(import.meta.url));

const CANONICAL_ORIGIN = "https://crackjob.co";
const REDIRECT_HOSTS = ["www.porpin.com", "porpin.com", "www.crackjob.co"];

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@prisma/client",
    "razorpay",
    "pdf-parse",
    "pdfjs-dist",
    "@napi-rs/canvas",
    "jszip",
    "tesseract.js",
    "word-extractor",
    "@tesseract.js-data/eng",
  ],
  // pdfjs loads cmaps and standard_fonts by path, so the file tracer misses them.
  outputFileTracingIncludes: {
    "/api/resume/upload": ["./node_modules/pdfjs-dist/**/*"],
    "/api/resume/parse": ["./node_modules/pdfjs-dist/**/*"],
    "/api/ai/document/parse": ["./node_modules/pdfjs-dist/**/*"],
  },
  async redirects() {
    const helpToGuide = [
      { source: "/help", destination: "/how-it-works/getting-started", permanent: true },
      { source: "/help/:topic", destination: "/how-it-works/:topic", permanent: true },
      {
        source: "/how-it-works/live-interview",
        destination: "/how-it-works/shortcuts",
        permanent: true,
      },
    ] as const;

    return [
      ...helpToGuide,
      ...REDIRECT_HOSTS.flatMap((host) => [
      {
        source: "/",
        has: [{ type: "host" as const, value: host }],
        destination: CANONICAL_ORIGIN,
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${CANONICAL_ORIGIN}/:path*`,
        permanent: true,
      },
    ]),
    ];
  },
  turbopack: {
    root: websiteRoot,
  },
  experimental: {
    // Keep soft-navigations snappy; dashboard menus remount less often.
    staleTimes: {
      dynamic: 60,
      static: 300,
    },
  },
  env: {
    NEXT_PUBLIC_GOOGLE_CONFIGURED: process.env.AUTH_GOOGLE_ID ? "true" : "false",
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
