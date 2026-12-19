import { notFound } from "next/navigation";
import { Assistant } from "@/features/assistant/Assistant";
import { Settings } from "./Settings";

export function SectionPage({
  section,
  demo,
  view,
  organization,
}: {
  section: string;
  demo: boolean;
  view?: string;
  organization?: string;
  page?: string;
  opportunity?: string;
  start?: boolean;
  conversationId?: string;
}) {
  if (demo) notFound();
  if (section === "settings") {
    if (view && view !== "workspace") notFound();
    return <Settings demo={false} view={view} organization={organization}/>;
  }
  if (section === "assistant") return <Assistant server/>;
  notFound();
}
