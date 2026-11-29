import { StoreShell } from "@/components/StoreShell";

/** Every store screen sits inside the store's frame. */
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <StoreShell>{children}</StoreShell>;
}
