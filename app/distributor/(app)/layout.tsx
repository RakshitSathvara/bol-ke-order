import { DistributorShell } from "@/components/DistributorShell";

/** Every distributor screen sits inside the distributor's frame. */
export default function DistributorLayout({ children }: { children: React.ReactNode }) {
  return <DistributorShell>{children}</DistributorShell>;
}
