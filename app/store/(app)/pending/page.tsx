import type { Metadata } from "next";
import { PendingScreen } from "./PendingScreen";

export const metadata: Metadata = { title: "Pending orders" };

export default function Page() {
  return <PendingScreen />;
}
