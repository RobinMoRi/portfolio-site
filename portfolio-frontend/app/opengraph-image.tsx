import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";

import { getHomeContent } from "@/lib/content";

// The picture shown when romori.dev is shared on LinkedIn, Slack and the
// like. It's drawn like the desktop: the night-sky wallpaper with peaks, the
// name in big letters, and a terminal window. Name and headline come from
// Prismic, so it changes with them.

export const alt = "romori.dev";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const ACCENT = "#1793d1";

export default async function Image() {
  const home = await getHomeContent();
  const [firstName = "romori", ...rest] = home.name.split(" ").filter(Boolean);
  const lastName = rest.join(" ").toLowerCase();

  const [black, mono, peaks] = await Promise.all([
    font("geist-sans/Geist-Black.ttf"),
    font("geist-mono/GeistMono-Regular.ttf"),
    readFile(path.join(process.cwd(), "public/wallpaper-peaks.svg"), "utf8"),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#0a0c12",
          backgroundImage: [
            "radial-gradient(circle at 78% 100%, rgba(23, 147, 209, 0.5), transparent 55%)",
            "radial-gradient(circle at 8% 0%, #1b2338, transparent 60%)",
            "linear-gradient(170deg, #0e1320 0%, #0a0c12 60%, #07080b 100%)",
          ].join(", "),
          fontFamily: "Geist Mono",
        }}
      >
        {/* The peaks, along the bottom. */}
        <img
          src={`data:image/svg+xml;base64,${Buffer.from(peaks).toString("base64")}`}
          width={1200}
          height={450}
          style={{ position: "absolute", left: 0, bottom: 0, objectFit: "cover" }}
          alt=""
        />

        {/* GNOME's top bar. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 36,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 22px",
            backgroundColor: "#000000",
            color: "#ffffff",
            fontSize: 17,
          }}
        >
          <div style={{ display: "flex", gap: 7 }}>
            <div style={{ width: 26, height: 9, borderRadius: 5, backgroundColor: "#ffffff" }} />
            <div style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: "rgba(255, 255, 255, 0.55)" }} />
            <div style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: "rgba(255, 255, 255, 0.55)" }} />
          </div>
          <div style={{ display: "flex" }}>romori.dev</div>
          <div style={{ display: "flex", width: 41 }} />
        </div>

        {/* A terminal window. */}
        <div
          style={{
            position: "absolute",
            top: 84,
            right: 64,
            width: 520,
            display: "flex",
            flexDirection: "column",
            borderRadius: 14,
            overflow: "hidden",
            backgroundColor: "#1e1e1e",
            border: "1px solid #3a3a3a",
            boxShadow: "0 24px 60px rgba(0, 0, 0, 0.55)",
          }}
        >
          <div
            style={{
              height: 44,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#303030",
              color: "#ffffff",
              fontSize: 16,
            }}
          >
            visitor@romori: ~
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "20px 24px 26px", fontSize: 20 }}>
            <Prompt command="whoami" />
            <div style={{ display: "flex", color: "#e6e6e6" }}>{home.name.toLowerCase()}</div>
            {/* Separate elements: the image renderer lays a fragment out as one row. */}
            {home.headline && <Prompt command="cat role" />}
            {home.headline && <div style={{ display: "flex", color: "#e6e6e6" }}>{home.headline}</div>}
            <div style={{ display: "flex", alignItems: "center" }}>
              <Prompt command="sudo hire robin" />
              <div style={{ width: 11, height: 22, marginLeft: 6, backgroundColor: "#e6e6e6" }} />
            </div>
          </div>
        </div>

        {/* The name, as on the wallpaper. */}
        <div style={{ position: "absolute", left: 64, bottom: 92, display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Geist",
              fontSize: 196,
              lineHeight: 0.9,
              letterSpacing: "-0.04em",
              color: "rgba(255, 255, 255, 0.92)",
            }}
          >
            {firstName.toLowerCase()}
            <span style={{ color: ACCENT }}>.</span>
          </div>
          {lastName && (
            <div style={{ display: "flex", marginTop: 14, fontSize: 26, color: "rgba(255, 255, 255, 0.65)" }}>
              {lastName}
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Geist", data: black, weight: 900, style: "normal" },
        { name: "Geist Mono", data: mono, weight: 400, style: "normal" },
      ],
    },
  );
}

function Prompt({ command }: { command: string }) {
  return (
    <div style={{ display: "flex" }}>
      <span style={{ color: ACCENT }}>visitor@romori</span>
      <span style={{ color: "#a6a6a6" }}>:~$&nbsp;</span>
      <span style={{ color: "#ffffff" }}>{command}</span>
    </div>
  );
}

async function font(file: string) {
  return readFile(path.join(process.cwd(), "node_modules/geist/dist/fonts", file));
}
