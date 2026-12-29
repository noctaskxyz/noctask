import { ASSETS } from "@/config/assets";
import { BRAND } from "@/config/brand";

export const Mark = ({ size = 26 }: { size?: number }) => <img src={ASSETS.mark} alt="" width={size} height={size} />;
export const Brand = ({ big = false }: { big?: boolean }) => (
  <span className={big ? "brand brand-big" : "brand"}><Mark size={big ? 54 : 27} /><span>{BRAND.name.toLowerCase()}</span></span>
);
