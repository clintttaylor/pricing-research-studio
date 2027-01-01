import type { MetadataRoute } from "next";
import { prelaunchNoindexEnabled } from "@/lib/prelaunch";
import { publicSiteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (prelaunchNoindexEnabled()) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }
  const origin = publicSiteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: ["/"],
      disallow: ["/api/", "/s/", "/share/", "/login", "/signup"],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
