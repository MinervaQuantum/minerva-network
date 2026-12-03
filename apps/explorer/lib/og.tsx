import { ImageResponse } from "next/og";
import { CHAIN_NAME } from "@/lib/config";

export const OG_SIZE = { width: 1200, height: 630 };

export function ogCard({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  const shown = title.length > 30 ? `${title.slice(0, 14)}…${title.slice(-12)}` : title;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(160deg, #06071a 0%, #0b0d26 60%, #101229 100%)",
          color: "#e1e5fb",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 22, border: "3px solid #a49bff", display: "flex" }} />
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>Minerva Explorer</div>
          <div style={{ fontSize: 24, color: "#8f95c4", marginLeft: 12 }}>{CHAIN_NAME}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 26, color: "#a49bff", textTransform: "uppercase", letterSpacing: 3 }}>{eyebrow}</div>
          <div style={{ fontSize: 64, fontWeight: 700, fontFamily: "monospace", letterSpacing: -1 }}>{shown}</div>
          {sub ? <div style={{ fontSize: 28, color: "#adb3cf" }}>{sub}</div> : null}
        </div>
        <div style={{ fontSize: 22, color: "#8f95c4" }}>Every block, every post-quantum signature, with its hash.</div>
      </div>
    ),
    OG_SIZE,
  );
}
