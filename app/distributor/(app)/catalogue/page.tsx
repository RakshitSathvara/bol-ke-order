import type { Metadata } from "next";
import { CatalogueAdmin } from "./CatalogueAdmin";

export const metadata: Metadata = { title: "Catalogue" };

export default function DistributorCataloguePage() {
  return <CatalogueAdmin />;
}
