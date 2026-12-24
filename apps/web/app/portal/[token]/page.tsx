import { Suspense } from "react";
import type { Metadata } from "next";
import { ClientPortalView } from "@/components/public/ClientPortalView";

export const metadata: Metadata = {
  title: "Client Portal | ADX OS",
};

async function PortalLoader({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ClientPortalView token={token} />;
}

export default function ClientPortalRoute({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090909] font-mono text-xs text-[#D4AF37]">
          Loading Client Portal...
        </div>
      }
    >
      <PortalLoader params={params} />
    </Suspense>
  );
}
