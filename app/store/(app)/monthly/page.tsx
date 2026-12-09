import type { Metadata } from "next";
import { MonthlyScreen } from "./MonthlyScreen";

export const metadata: Metadata = { title: "Monthly draft" };

export default function Page() {
  return <MonthlyScreen />;
}
