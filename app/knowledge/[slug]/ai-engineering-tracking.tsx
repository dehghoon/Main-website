"use client";
import { useEffect } from "react";
export default function AiEngineeringTracking() {
 useEffect(() => {
  if (!["www.linkoteq.com","linkoteq.com"].includes(window.location.hostname)) return;
  const handler = (event: MouseEvent) => {
   const anchor = event.target instanceof Element ? event.target.closest("a") : null;
   if (!anchor || !anchor.closest("main[data-ai-engineering]")) return;
   const url = new URL(anchor.href, window.location.origin);
   const name = url.pathname === "/customer-login" && url.searchParams.get("tool") === "3d_model" ? "beta_cta_click" : url.origin === window.location.origin && url.pathname.startsWith("/tools") ? "engineering_tool_click" : url.hostname === "youtu.be" && url.pathname === "/d_z3voPK8eg" ? "video_link_click" : null;
   if (!name) return;
   const gtag = (window as Window & {gtag?: (...args: unknown[]) => void}).gtag;
   gtag?.("event", name, {source_page:"ai_structural_engineering",destination_path:url.pathname});
  };
  document.addEventListener("click",handler);
  return () => document.removeEventListener("click",handler);
 }, []);
 return null;
}
