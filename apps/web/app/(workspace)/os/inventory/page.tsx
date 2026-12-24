import type { Metadata } from "next";
import { InventoryWorkspace } from "@/components/workspaces/InventoryWorkspace";

export const metadata: Metadata = {
  title: "Inventory & Warehouse",
};

export default function InventoryPage() {
  return <InventoryWorkspace />;
}
