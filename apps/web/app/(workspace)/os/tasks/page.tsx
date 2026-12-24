import type { Metadata } from "next";
import { TasksApprovalsWorkspace } from "@/components/workspaces/TasksApprovalsWorkspace";

export const metadata: Metadata = {
  title: "Tasks & Approvals",
};

export default function TasksPage() {
  return <TasksApprovalsWorkspace />;
}
