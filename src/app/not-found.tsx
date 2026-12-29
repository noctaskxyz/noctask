import Link from "next/link";
import { Hero } from "@/components/site/Page";
export const metadata = { title: "Nothing here" };
export default function NotFound() {
  return <Hero scene="lens" icon="search" label="404" title="Nobody left a page here" buttons={<><Link className="btn btn-lime" href="/">First page</Link><Link className="btn btn-dark" href="/app">Your desk</Link></>}>The address may be mistyped, or the page was moved.</Hero>;
}
