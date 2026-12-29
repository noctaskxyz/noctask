import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";
import { ROUTES } from "@/config/nav";
export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.filter((r) => r !== "/app").map((r) => ({ url: `${BRAND.url}${r === "/" ? "" : r}` }));
}
