import type { Metadata } from "next";
import { ShopsScreen } from "./ShopsScreen";

export const metadata: Metadata = { title: "Shops" };

export default function DistributorShopsPage() {
  return <ShopsScreen />;
}
