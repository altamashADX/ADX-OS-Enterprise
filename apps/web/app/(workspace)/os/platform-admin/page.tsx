import type { Metadata } from "next";
import { PlatformAdminWorkspace } from "@/components/workspaces/PlatformAdminWorkspace";

export const metadata: Metadata = {
  title: "Platform Super-Admin",
};

export default function PlatformAdminPage() {
  return <PlatformAdminWorkspace />;
}
