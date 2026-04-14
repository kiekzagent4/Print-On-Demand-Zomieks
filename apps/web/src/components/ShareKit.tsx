/**
 * ShareKit — opinionated share component tuned for SA seller / cold-traffic
 * conversion.
 *
 * Why this exists alongside ShareButtons.tsx:
 *  - ShareButtons is a generic six-icon row used on PDPs / public pages.
 *  - ShareKit is the *seller-side* prompt that appears at conversion moments
 *    (after publish, on checkout success, on the "first sale" success panel)
 *    and ships with PRE-WRITTEN captions tuned for TikTok hooks and SA
 *    WhatsApp group-chat etiquette so a non-marketer can still send something
 *    that converts.
 *
 * Captions are intentionally in the user's voice ("just dropped my first
 * shirt, …") rather than corporate ("Check out my new product on …").
 */

import { useState } from "react";
import { useToast } from "./Toast";

export type ShareKitProps = {
  /** The URL that will be shared. Always required. */
  url: string;
  /** Storefront/product/brand name used inside the captions. */
  brand: string;
  /** Optional — sharper TikTok hook overrides the default. */
  tiktokCaption?: string;
  /** Optional — overrides the default WhatsApp message. */
  whatsappMessage?: string;
  /** Optional className passthrough (sits on the outer wrapper). */
  className?: string;
};

/** Default copy. Tuned for SA seller voice + first-drop framing. */
function defaultTikTokCaption(brand: string, url: string): string {
  return [
    `just dropped ${brand} 🇿🇦`,
    `if it goes viral i print every order myself 👀`,
    `link in bio or here ⤵️ ${url}`,
    "",
    `#southafrica #smallbusiness #fyp #foryou #merch #tshirtbusiness #ZAfashion`,
  ].join("\n");
}

function defaultWhatsAppMessage(brand: string, url: string): string {
  return [
    `Yo — just launched my own clothing line, ${brand} 🙌`,
    `If you like it grab one and tag me. Every order helps me keep printing.`,
    url,
  ].join("\n");
}

export function ShareKit({
  url,
  brand,
  tiktokCaption,
  whatsappMessage,
  className,
}: ShareKitProps) {
  const { addToast } = useToast();
  const [copied, setCopied] = useState<"tiktok" | "whatsapp" | "url" | null>(null);

  const tikTok = tiktokCaption ?? defaultTikTokCaption(brand, url);
  const whatsApp = whatsappMessage ?? defaultWhatsAppMessage(brand, url);

  const copy = async (kind: "tiktok" | "whatsapp" | "url", text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(kind);
    addToast(`${label} copied — paste it where the eyeballs are`, "success");
    setTimeout(() => setCopied((c) => (c === kind ? null : c)), 2200);
  };

  return (
    <div
      className={className}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        background: "#fff",
        borderRadius: 14,
        border: "1px solid #ede9fe",
        padding: 16,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "#111827" }}>
        Share to get your first sale
      </div>
      <p style={{ margin: "0 0 4px", fontSize: "0.8rem", color: "#6b7280" }}>
        We pre-wrote these for you. Copy, paste, hit post.
      </p>

      {/* TikTok caption */}
      <ChannelBlock
        accent="#000"
        platform="TikTok"
        hint="Paste this as your video caption. The first line is the hook — keep it."
        body={tikTok}
        href={`https://www.tiktok.com/share?url=${encodeURIComponent(url)}&title=${encodeURIComponent(brand)}`}
        copied={copied === "tiktok"}
        onCopy={() => copy("tiktok", tikTok, "TikTok caption")}
      />

      {/* WhatsApp message */}
      <ChannelBlock
        accent="#25D366"
        platform="WhatsApp"
        hint="Send to your status + your top 3 group chats first. That's how SA brands break out."
        body={whatsApp}
        href={`https://wa.me/?text=${encodeURIComponent(whatsApp)}`}
        copied={copied === "whatsapp"}
        onCopy={() => copy("whatsapp", whatsApp, "WhatsApp message")}
      />

      {/* Bare link copy */}
      <button
        type="button"
        onClick={() => copy("url", url, "Store link")}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "10px 12px",
          borderRadius: 10,
          border: "1px dashed #d1d5db",
          background: "#fafafa",
          cursor: "pointer",
          fontSize: "0.82rem",
          color: "#374151",
          textAlign: "left",
        }}
      >
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            flex: 1,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          }}
        >
          {url}
        </span>
        <span style={{ fontWeight: 700, color: copied === "url" ? "#16a34a" : "#7b2cbf" }}>
          {copied === "url" ? "Copied" : "Copy link"}
        </span>
      </button>
    </div>
  );
}

function ChannelBlock({
  accent,
  platform,
  hint,
  body,
  href,
  copied,
  onCopy,
}: {
  accent: string;
  platform: string;
  hint: string;
  body: string;
  href: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div
      style={{
        border: "1px solid #f1f5f9",
        borderRadius: 12,
        overflow: "hidden",
        background: "#fafafa",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 12px",
          background: "#fff",
          borderBottom: "1px solid #f1f5f9",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: accent }} aria-hidden />
          <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#111827" }}>{platform}</span>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            onClick={onCopy}
            style={{
              padding: "5px 10px",
              borderRadius: 7,
              border: "1px solid #e5e7eb",
              background: copied ? "#16a34a" : "#fff",
              color: copied ? "#fff" : "#374151",
              fontSize: "0.72rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: "5px 10px",
              borderRadius: 7,
              border: "1px solid #e5e7eb",
              background: accent,
              color: "#fff",
              fontSize: "0.72rem",
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Open
          </a>
        </div>
      </div>
      <pre
        style={{
          margin: 0,
          padding: "10px 12px",
          fontSize: "0.78rem",
          lineHeight: 1.5,
          color: "#374151",
          fontFamily: "inherit",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {body}
      </pre>
      <div style={{ padding: "6px 12px 10px", fontSize: "0.7rem", color: "#9ca3af" }}>
        {hint}
      </div>
    </div>
  );
}
