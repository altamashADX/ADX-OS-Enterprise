import type { Metadata } from "next";
import { BusinessIntelligenceWorkspace } from "@/components/workspaces/BusinessIntelligenceWorkspace";

export const metadata: Metadata = {
  title: "Business Intelligence",
};

export default function AnalyticsPage() {
  return <BusinessIntelligenceWorkspace />;
}
