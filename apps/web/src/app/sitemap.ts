import { MetadataRoute } from "next"

const APP_URL =
  (typeof process.env.NEXT_PUBLIC_APP_URL === "string"
    ? process.env.NEXT_PUBLIC_APP_URL
    : undefined) ?? "http://localhost:3000"

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/templates",
    "/dashboard",
    "/pricing",
    "/auth/signin",
    "/auth/signup",
  ]

  return routes.map((route) => ({
    url: `${APP_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" ? "daily" : "weekly",
    priority: route === "" ? 1 : 0.7,
  }))
}
