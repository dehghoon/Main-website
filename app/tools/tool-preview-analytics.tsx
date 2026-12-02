"use client";

import { useEffect, useRef } from "react";
import { trackToolFunnel } from "@/lib/tool-funnel-analytics";
import { toolRequestPath, type PublicTool } from "@/lib/tool-discovery";
import { ENGINEERING_TOOLS } from "@/lib/tool-access/catalog";
import { useInternalToolsAccess } from "../components/header-auth-bridge";
import styles from "./tools.module.css";

export default function ToolPreviewAnalytics({
  toolKey,
  trialDays,
  url,
  internalLabel,
}: {
  toolKey: PublicTool["key"];
  trialDays: PublicTool["trialDays"];
  url: PublicTool["url"];
  internalLabel?: string;
}) {
  const viewed = useRef(false);
  const accessType = trialDays ? "trial" : "beta";
  const internalTools = useInternalToolsAccess();

  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    trackToolFunnel("tool_preview_view", toolKey, accessType);
  }, [toolKey, accessType]);

  const launchLabel = internalLabel ?? (toolKey === "3d_model" ? "Open 3D Model" : `Open ${ENGINEERING_TOOLS.find(tool => tool.key === toolKey)?.name ?? "tool"}`);
  if (internalTools && url) {
    return <>
      <a className="primaryButton" href={url}>{launchLabel}</a>
      <p className={styles.note}>Internal access — no Trial or Beta request is required.</p>
    </>;
  }

  return (
    <>
      <a
        className="primaryButton"
        href={toolRequestPath(toolKey)}
        onClick={() => trackToolFunnel("tool_access_cta_click", toolKey, accessType)}
      >
        {trialDays ? `Request a ${trialDays}-day Trial` : "Request Beta access"}
      </a>
      <p className={styles.note}>
        {trialDays
          ? "Create an account or sign in, accept the engineering disclaimer, and submit a request for approval."
          : "Create an account or sign in, opt in to experimental tools, and submit a Beta request for approval."}
      </p>
    </>
  );
}
