/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Designed and built to support the IT team at JoeHan Network Marketing LTD.
 * Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "X-Author",
            value: "Adedamola Ogunlala <collinsogunlala@gmail.com>",
          },
          {
            key: "X-Copyright",
            value: "Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.",
          },
          {
            key: "X-License-Notice",
            value:
              "Proprietary - Built by Adedamola Ogunlala (collinsogunlala@gmail.com) to support the JoeHan team; not transferable to JoeHan, permitted for internal use by JoeHan only. See /legal",
          },
        ],
      },
      {
        // Permit same-origin inline preview (e.g. PDFs inside the in-app attachment viewer modal)
        // while still blocking cross-origin framing on every attachment response.
        source: "/api/attachments/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
