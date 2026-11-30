import type { Metadata } from "next";
import { Landing } from "@/components/Landing";

export const metadata: Metadata = {
  title: { absolute: "Bol ke Order · Kirana reordering by voice" },
};

/** The front door: what the app does, and a way into each site. */
export default function Home() {
  return <Landing />;
}
