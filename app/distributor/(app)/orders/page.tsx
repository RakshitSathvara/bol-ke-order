import type { Metadata } from "next";
import { InboxScreen } from "./InboxScreen";

export const metadata: Metadata = { title: "Orders" };

export default function DistributorOrdersPage() {
  return <InboxScreen />;
}
