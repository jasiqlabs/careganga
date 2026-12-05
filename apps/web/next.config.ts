import type { NextConfig } from "next";
const config: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 3600,
    remotePatterns: [
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "*.firebasestorage.app" },
      { protocol: "https", hostname: "storage.googleapis.com" },
    ],
  },
  async headers() {
    return [
      { source: "/images/:path*", headers: [
        { key:"Cache-Control",value:"public, max-age=31536000, immutable" }
      ]},
      { source: "/:file(.*\\.webp)", headers: [
        { key:"Cache-Control",value:"public, max-age=31536000, immutable" }
      ]},
      { source: "/:path*", headers: [
        { key:"X-Content-Type-Options",value:"nosniff" },
        { key:"X-Frame-Options",value:"DENY" },
        { key:"Referrer-Policy",value:"strict-origin-when-cross-origin" },
        { key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()" }
      ]},
      { source: "/api/public/content/media/:path*", headers: [
        { key:"X-Frame-Options",value:"SAMEORIGIN" }
      ]},
      { source: "/api/cms-file-preview/:path*", headers: [
        { key:"X-Frame-Options",value:"SAMEORIGIN" }
      ]}
    ];
  }
};
export default config;
