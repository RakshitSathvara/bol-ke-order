import type { Metadata } from "next";
import { DashboardScreen } from "./DashboardScreen";

export const metadata: Metadata = { title: "Distributor dashboard" };

export default function DistributorHomePage() {
  return <DashboardScreen />;
}
