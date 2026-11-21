import type { Metadata } from "next";
import { LoginScreen } from "@/components/LoginScreen";

export const metadata: Metadata = { title: "Distributor sign in" };

export default function DistributorLoginPage() {
  return <LoginScreen role="distributor" />;
}
