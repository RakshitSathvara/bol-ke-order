import type { Metadata } from "next";
import { DistributorSetup } from "./DistributorSetup";

export const metadata: Metadata = { title: "Setup" };

/** Outside the (app) folder, so it has no frame: the dashboard opens once it is done. */
export default function DistributorSetupPage() {
  return <DistributorSetup />;
}
