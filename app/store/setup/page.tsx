import type { Metadata } from "next";
import { StoreSetup } from "./StoreSetup";

export const metadata: Metadata = { title: "Setup" };

/** Outside the (app) folder, so it has no frame: the store's screens open once it is done. */
export default function StoreSetupPage() {
  return <StoreSetup />;
}
