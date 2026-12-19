"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Bot, Maximize2, X } from "lucide-react";
import { Button } from "@/components/ui/controls";
import { workspacePath } from "@/features/workspace/command-catalog";
import { useWorkspaceNavigation } from "@/features/workspace/WorkspaceTools";
import { OperationalAssistantPanel } from "./OperationalAssistantPanel";
import "@/styles/saints-ai-ops.css";

export function AssistantQuickLauncher() {
  const active = useWorkspaceNavigation()?.active;
  const pathname = usePathname();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [originPath, setOriginPath] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      const firstField = dialog.querySelector<HTMLElement>("textarea, input, button");
      (firstField ?? closeButtonRef.current)?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (open && originPath && pathname !== originPath) {
      dialogRef.current?.close();
    }
  }, [open, originPath, pathname]);

  if (!active) return null;

  function openDrawer() {
    setOriginPath(pathname);
    setOpen(true);
  }

  function closeDrawer() {
    dialogRef.current?.close();
  }

  return (
    <>
      <Button
        ref={triggerRef}
        variant="secondary"
        className="saints-ai-launcher-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openDrawer}
      >
        <Bot size={16} aria-hidden="true" />
        <span>Saints IA</span>
      </Button>

      <dialog
        ref={dialogRef}
        className="saints-ai-drawer"
        aria-labelledby={titleId}
        onClick={event => {
          if (event.target === dialogRef.current) {
            closeDrawer();
          }
        }}
        onClose={() => {
          setOpen(false);
          setOriginPath(null);
          triggerRef.current?.focus();
        }}
      >
        <div className="saints-ai-drawer-header">
          <div className="saints-ai-drawer-title">
            <Bot size={18} aria-hidden="true" />
            <h2 id={titleId}>Saints IA</h2>
          </div>
          <div className="saints-ai-drawer-actions">
            <Link
              prefetch={false}
              href={workspacePath("/app/assistant", active.id)}
              className="button secondary sa-compact-action"
              onClick={closeDrawer}
            >
              <Maximize2 size={14} aria-hidden="true" />
              Abrir em tela cheia
            </Link>
            <Button
              ref={closeButtonRef}
              variant="secondary"
              aria-label="Fechar Saints IA"
              className="saints-ai-drawer-close"
              onClick={closeDrawer}
            >
              <X size={17} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="saints-ai-drawer-body">
          {open && (
            <OperationalAssistantPanel
              key={active.id}
              organizationId={active.id}
              organizationName={active.name}
              segment={active.segment ?? "geral"}
              role={active.role}
              pathname={pathname}
              variant="drawer"
              onNavigate={closeDrawer}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
