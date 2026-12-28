import type { Metadata } from "next";
import { PublicFrame } from "@/components/layout/PublicFrame";
import { AcceptStudioInvitation } from "@/features/workspace/AcceptStudioInvitation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Convite para o estúdio · Saints",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <PublicFrame title="Convite para o estúdio"><AcceptStudioInvitation /></PublicFrame>;
}
