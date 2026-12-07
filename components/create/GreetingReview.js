"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ListChecks, X as XIcon } from "lucide-react";
import { C } from "@/lib/theme";

/* ══════════════════════════════════════════════════════════════════════
   CHECK YOUR CARD — the last step of the greeting card wizard
   (app/greetings/create/page.js), above "Pay & create my link".

   The few things a card is made of — who it's to, who it's from, the
   message, their own verse and photo — as a plain form, so a typo is
   fixed in place rather than by starting again. Edits go straight into
   the tokens the phone preview renders. The invitation version is
   components/create/AnswerReview.js.
   ══════════════════════════════════════════════════════════════════════ */

const label = { fontSize: 11.5, fontWeight: 700, color: C.muted, display: "block", marginBottom: 4 };
const input = {
  width: "100%", boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10,
  padding: "8px 10px", fontSize: 13.5, fontFamily: "inherit", background: "#fff", color: C.ink,
};

export default function GreetingReview({ tokens, onChange, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const verse = tokens?.verse;
  const photo = tokens?.media?.photoUrl;
  const coverPhoto = tokens?.cover?.photoUrl;
  const setField = (k, max) => (e) => { const v = e.target.value.slice(0, max); onChange((t) => ({ ...t, [k]: v })); };

  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, background: "#fffdf9", marginBottom: 14 }}>
      <button type="button" onClick={() => setOpen((o) => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 9, padding: "12px 14px", background: "none", border: 0, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
        <ListChecks size={16} color={C.heart} />
        <span style={{ flex: 1 }}>
          <strong style={{ fontSize: 14, color: C.ink }}>Check your card</strong>
          <span style={{ display: "block", fontSize: 12, color: C.muted }}>Fix anything here — the preview updates as you type.</span>
        </span>
        {open ? <ChevronUp size={16} color={C.muted} /> : <ChevronDown size={16} color={C.muted} />}
      </button>

      {open && (
        <div style={{ padding: "0 14px 14px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" }}>
            <label style={{ display: "block", marginBottom: 10 }}>
              <span style={label}>To</span>
              <input value={tokens?.to || ""} onChange={setField("to", 60)} style={input} />
            </label>
            <label style={{ display: "block", marginBottom: 10 }}>
              <span style={label}>From</span>
              <input value={tokens?.from || ""} onChange={setField("from", 60)} style={input} />
            </label>
          </div>
          <label style={{ display: "block", marginBottom: 10 }}>
            <span style={label}>Message ({(tokens?.message || "").length}/600)</span>
            <textarea value={tokens?.message || ""} onChange={setField("message", 600)} rows={4}
              style={{ ...input, minHeight: 90, resize: "vertical", lineHeight: 1.45 }} />
          </label>

          {verse && (verse.title || (verse.lines || []).length > 0) && (
            <label style={{ display: "block", marginBottom: 10 }}>
              <span style={label}>Your verse (one line per line)</span>
              <input value={verse.title || ""} placeholder="Title" style={{ ...input, marginBottom: 6 }}
                onChange={(e) => { const v = e.target.value.slice(0, 60); onChange((t) => ({ ...t, verse: { ...(t.verse || {}), title: v } })); }} />
              <textarea value={(verse.lines || []).join("\n")} rows={4} style={{ ...input, minHeight: 80, resize: "vertical", lineHeight: 1.45 }}
                onChange={(e) => { const lines = e.target.value.split("\n").slice(0, 8); onChange((t) => ({ ...t, verse: { ...(t.verse || {}), lines } })); }} />
            </label>
          )}

          {(photo || coverPhoto) && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {[[coverPhoto, "On the cover", () => onChange((t) => ({ ...t, cover: null }))],
                [photo, "Inside, with your message", () => onChange((t) => ({ ...t, media: { ...(t.media || {}), photoUrl: null } }))]]
                .filter(([u]) => u)
                .map(([u, where, remove]) => (
                  <div key={where} style={{ width: 120, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, overflow: "hidden", position: "relative" }}>
                    <img src={u} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block" }} />
                    <span style={{ display: "block", fontSize: 11.5, padding: "6px 8px", color: C.muted }}>{where}</span>
                    <button type="button" onClick={remove} aria-label={`Remove the photo ${where.toLowerCase()}`}
                      style={{ position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: "50%", border: 0, background: "rgba(0,0,0,.55)", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}>
                      <XIcon size={13} />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
