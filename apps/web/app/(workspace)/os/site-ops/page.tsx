import type { Metadata } from "next";
import { SiteOpsWorkspace } from "@/components/workspaces/SiteOpsWorkspace";

export const metadata: Metadata = {
  title: "Site Operations",
};

export default function SiteOpsPage() {
  return <SiteOpsWorkspace />;
}
