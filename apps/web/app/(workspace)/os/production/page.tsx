import type { Metadata } from "next";
import { ProductionWorkspace } from "@/components/workspaces/ProductionWorkspace";

export const metadata: Metadata = {
  title: "Fabrication & Production",
};

export default function ProductionPage() {
  return <ProductionWorkspace />;
}
