import { Desk } from "@/components/app/Desk";
import { meta } from "@/components/site/Page";
export const metadata = { ...meta("/app", "Your desk", "Your watchlist, night hour, spending ceiling and pages."), robots: { index: false } };
export default function Page() {
  return <Desk />;
}
