import { BarChart3, Box, Layers, Orbit, Share2 } from "lucide-react";
import type { Division } from "@/content/divisions";

export function DivisionIcon({
  iconKey,
  className = "h-5 w-5 text-[#E7C96D]",
}: {
  iconKey: Division["iconKey"];
  className?: string;
}) {
  switch (iconKey) {
    case "ai":
      return <Box className={className} strokeWidth={1.6} aria-hidden />;
    case "growth":
      return <BarChart3 className={className} strokeWidth={1.6} aria-hidden />;
    case "digital":
      return <Layers className={className} strokeWidth={1.6} aria-hidden />;
    case "nexus":
      return <Share2 className={className} strokeWidth={1.6} aria-hidden />;
    case "studios":
      return <Orbit className={className} strokeWidth={1.6} aria-hidden />;
  }
}
