import { StatusBoard } from "@/components/site/StatusBoard";
import { meta } from "@/components/site/Page";
export const metadata = meta("/status", "Service state", "Whether the chain, the store and the model of NOCTASK answer, and how much of the money limits is used.");
export default function Page() {
  return <StatusBoard />;
}
