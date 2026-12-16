"use client";

import { useEffect, useRef } from "react";

function sendEvent(slug: string, kind: "visit" | "whatsapp_click") {
  void fetch("/api/v1/capture/" + slug + "/events", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }),
    credentials: "omit", keepalive: true, cache: "no-store",
  }).catch(() => {});
}

export function CaptureContact({ slug, href }: { slug: string; href?: string }) {
  const counted = useRef(false);
  useEffect(() => {
    function visit() {
      if (counted.current || document.visibilityState !== "visible") return;
      counted.current = true;
      sendEvent(slug, "visit");
    }
    visit();
    document.addEventListener("visibilitychange", visit);
    return () => document.removeEventListener("visibilitychange", visit);
  }, [slug]);

  return href && <a className="button" href={href} target="_blank" rel="noopener noreferrer"
    onAuxClick={event => { if (event.button === 1) sendEvent(slug, "whatsapp_click"); }}
    onClick={() => sendEvent(slug, "whatsapp_click")}>Conversar no WhatsApp</a>;
}
