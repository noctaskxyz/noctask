import type { MetadataRoute } from "next";
import { ASSETS } from "@/config/assets";
import { BRAND } from "@/config/brand";
export default function manifest(): MetadataRoute.Manifest {
  return { name: BRAND.name, short_name: BRAND.name, description: BRAND.tagline, start_url: "/app", display: "standalone", background_color: "#000000", theme_color: "#000000", icons: [{ src: ASSETS.icon, sizes: "192x192", type: "image/png" }, { src: ASSETS.iconBig, sizes: "512x512", type: "image/png" }] };
}
