import type { Metadata } from "next";
import { LoginScreen } from "@/components/LoginScreen";

export const metadata: Metadata = { title: "Shop sign in" };

export default function StoreLoginPage() {
  return <LoginScreen role="store" />;
}
