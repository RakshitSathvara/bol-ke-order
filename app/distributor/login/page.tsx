import type { Metadata } from "next";
import { SignIn } from "@/components/SignIn";

export const metadata: Metadata = { title: "Distributor sign in" };

/** Outside the (app) folder, so it has no frame (Plan 04, step 4). */
export default function DistributorLoginPage() {
  return <SignIn site="distributor" />;
}
