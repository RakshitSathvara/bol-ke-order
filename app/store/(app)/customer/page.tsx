import type { Metadata } from "next";
import { CustomerScreen } from "./CustomerScreen";

export const metadata: Metadata = { title: "Customer" };

export default function Page() {
  return <CustomerScreen />;
}
