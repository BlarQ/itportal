/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Designed and built to support the IT team at JoeHan Network Marketing LTD.
 * Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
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
    ];
  },
};

export default nextConfig;
