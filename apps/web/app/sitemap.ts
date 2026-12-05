import type { MetadataRoute } from "next";
import { DOCS } from "@/lib/docs";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "accounts/", "network/", "build/", "security/", "core-v1/", "roadmap/",
  "verify/", "bridge/", "token/", "docs/", "privacy/", "media/"];
  const now = new Date();
  return [
    ...pages.map((page) => ({ url: `${SITE_URL}/${page}`, lastModified: now, changeFrequency: "weekly" as const, priority: page === "" ? 1 : 0.7 })),
    ...DOCS.map((doc) => ({ url: `${SITE_URL}/docs/${doc.slug}/`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
