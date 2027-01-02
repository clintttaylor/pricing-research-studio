import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["pg", "pdfkit", "pptxgenjs", "stripe", "jszip"],
  async headers() {
    const sensitive = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/s/:path*", headers: sensitive },
      { source: "/share/:path*", headers: sensitive },
      { source: "/api/survey/:path*", headers: sensitive },
      { source: "/api/mcp-backend", headers: sensitive },
      { source: "/api/mcp-backend/:path*", headers: sensitive },
      { source: "/login", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/signup", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
