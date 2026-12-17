/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Voluntarily designed for JoeHan Network Marketing LTD under limited internal-use terms.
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
              "Proprietary - Voluntarily designed for JoeHan internal use only; all IP retained by Adedamola Ogunlala (collinsogunlala@gmail.com). See /legal",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
