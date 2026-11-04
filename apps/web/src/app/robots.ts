import { MetadataRoute } from "next"

const APP_URL =
  (typeof process.env.NEXT_PUBLIC_APP_URL === "string"
    ? process.env.NEXT_PUBLIC_APP_URL
    : undefined) ?? "http://localhost:3000"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin/", "/auth/", "/dashboard/"],
    },
    sitemap: `${APP_URL}/sitemap.xml`,
  }
}
