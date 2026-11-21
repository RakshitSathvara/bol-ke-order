import type { Metadata } from "next";
import { CatalogueScreen } from "./CatalogueScreen";

export const metadata: Metadata = { title: "Catalogue" };

export default function CataloguePage() {
  return <CatalogueScreen />;
}
