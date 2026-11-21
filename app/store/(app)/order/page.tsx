import type { Metadata } from "next";
import { OrderDesk } from "./OrderDesk";

export const metadata: Metadata = { title: "Speak an order" };

export default function OrderPage() {
  return <OrderDesk />;
}
