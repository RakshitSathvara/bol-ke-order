import type { Metadata } from "next";
import { StockScreen } from "./StockScreen";

export const metadata: Metadata = { title: "My stock" };

export default function Page() {
  return <StockScreen />;
}
