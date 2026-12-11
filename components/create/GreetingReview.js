"use client";

import { useRef, useState } from "react";
import { Pencil, Check, X as XIcon, ListChecks, ImagePlus, RefreshCw, Trash2, Loader2, Lock } from "lucide-react";
import { C } from "@/lib/theme";

/* ══════════════════════════════════════════════════════════════════════
   CHECK YOUR CARD — the greeting card wizard's answers, one by one
   (app/greetings/create/page.js), shown above "Pay & create my link".

   Every answer the sender gave in the chat is a row: who it's to, who
   it's from, the message, the verse on page one, the cover photo and
   the photo inside. Each row has its own Edit button, so a typo is fixed
   in place — one answer at a time — rather than by starting again; the
   photos can be replaced or removed. Saving an answer also rewrites the
   sender's own bubble in the chat (the page's `onAnswer`), so the chat
   and the card always agree.

   AnswerEditor is also used by the chat itself: the pencil on each of
   the sender's bubbles opens the same editor right there in the thread.
   The invitation version is components/create/AnswerReview.js.
   ══════════════════════════════════════════════════════════════════════ */

export const ANSWER_FIELDS = {
  to: { label: "Who it's for", max: 60 },
  from: { label: "Who it's from", max: 60 },
  message: { label: "Your message", max: 600, multi: true },
  verse: { label: "The verse on page one", multi: true },
};

/** The text an answer's editor starts with: the sender's own, or the verse we wrote. */
export function answerValue(field, tokens, words) {
  if (field === "verse") {
    const v = tokens?.verse;
    const own = v && (String(v.title || "").trim() || (v.lines || []).some((l) => String(l).trim()));
    return own ? [v.title || "", ...(v.lines || [])].join("\n") : [words?.title || "", ...(words?.verse || [])].join("\n");
  }
  return tokens?.[field] || "";
}

const input = {
  width: "100%", boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10,
  padding: "9px 11px", fontSize: 14, fontFamily: "inherit", background: "#fff", color: C.ink, lineHeight: 1.45,
};
const small = { display: "inline-flex", alignItems: "center", gap: 5, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" };

/** One answer, being edited: Save writes it, Cancel leaves it as it was. */
export function AnswerEditor({ field, initial, onSave, onCancel, onReset }) {
  const f = ANSWER_FIELDS[field] || {};
  const [v, setV] = useState(initial || "");
  const verse = field === "verse";
  const clean = verse ? v.split("\n").slice(0, 9).join("\n") : v.slice(0, f.max || 600);
  const ok = verse ? clean.trim().length > 0 : clean.trim().length > 0;
  const save = () => { if (ok) onSave(clean); };
  return (
    <div style={{ width: "100%" }}>
      {f.multi ? (
        <textarea autoFocus value={v} rows={verse ? 6 : 5} onChange={(e) => setV(e.target.value)}
          style={{ ...input, minHeight: verse ? 130 : 110, resize: "vertical" }} aria-label={f.label} />
      ) : (
        <input autoFocus value={v} onChange={(e) => setV(e.target.value)} style={input} aria-label={f.label}
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") onCancel(); }} />
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: C.muted, flex: 1, minWidth: 120 }}>
          {verse ? "First line is the title, then up to 8 lines." : f.max ? `${clean.length}/${f.max}` : ""}
        </span>
        {verse && onReset && <button type="button" style={small} onClick={onReset}><RefreshCw size={12} /> Use ours</button>}
        <button type="button" style={small} onClick={onCancel}><XIcon size={12} /> Cancel</button>
        <button type="button" disabled={!ok} onClick={save}
          style={{ ...small, background: ok ? C.heart : "#ccc", borderColor: "transparent", color: "#fff", cursor: ok ? "pointer" : "default" }}>
          <Check size={12} /> Save
        </button>
      </div>
    </div>
  );
}

function Row({ label, children, actions, editing }) {
  return (
    <div style={{ padding: "11px 0", borderTop: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: editing ? 7 : 3 }}>
        <span style={{ flex: 1, fontSize: 11.5, fontWeight: 800, color: C.muted, letterSpacing: ".04em", textTransform: "uppercase" }}>{label}</span>
        {!editing && actions}
      </div>
      {children}
    </div>
  );
}

export default function GreetingReview({
  tokens, onAnswer, onTokens, words, coverChoices = [], canPhotos, requirePhotos, onUpload, uploading,
}) {
  const [editing, setEditing] = useState(null); // one answer at a time
  const coverFile = useRef(null);
  const photoFile = useRef(null);
  const verseOwn = tokens?.verse && (String(tokens.verse.title || "").trim() || (tokens.verse.lines || []).some((l) => String(l).trim()));
  const verseTitle = verseOwn ? tokens.verse.title : words?.title;
  const verseLines = verseOwn ? (tokens.verse.lines || []) : (words?.verse || []);

  const cover = tokens?.cover;
  const coverThumb = cover?.photoUrl || coverChoices.find((c) => c.id === cover?.id)?.thumb || coverChoices[0]?.thumb;
  const photo = tokens?.media?.photoUrl;
  const pickFile = (ref) => requirePhotos ? requirePhotos(() => ref.current?.click()) : ref.current?.click();
  const editBtn = (key, text = "Edit") => (
    <button type="button" style={small} onClick={() => setEditing(key)}><Pencil size={12} /> {text}</button>
  );

  const textRow = (field, shown) => (
    <Row key={field} label={ANSWER_FIELDS[field].label} editing={editing === field} actions={editBtn(field)}>
      {editing === field ? (
        <AnswerEditor field={field} initial={answerValue(field, tokens, words)}
          onSave={(v) => { onAnswer(field, v); setEditing(null); }}
          onCancel={() => setEditing(null)}
          onReset={field === "verse" ? () => { onAnswer("verse", null); setEditing(null); } : undefined} />
      ) : shown}
    </Row>
  );

  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, background: "#fffdf9", marginBottom: 14, padding: "12px 14px 4px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 8 }}>
        <ListChecks size={16} color={C.heart} />
        <span style={{ flex: 1 }}>
          <strong style={{ fontSize: 14, color: C.ink }}>Check your card before paying</strong>
          <span style={{ display: "block", fontSize: 12, color: C.muted }}>Tap Edit on any answer to change it — the preview updates straight away.</span>
        </span>
      </div>

      {textRow("to", <div style={{ fontSize: 14.5, color: C.ink, fontWeight: 600 }}>{tokens?.to || <em style={{ color: C.muted }}>Not given</em>}</div>)}
      {textRow("from", <div style={{ fontSize: 14.5, color: C.ink, fontWeight: 600 }}>{tokens?.from || <em style={{ color: C.muted }}>Not given</em>}</div>)}
      {textRow("message", <div style={{ fontSize: 14, color: C.ink, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{tokens?.message || <em style={{ color: C.muted }}>No message</em>}</div>)}
      {textRow("verse", (
        <div style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.5 }}>
          {verseTitle && <strong style={{ display: "block" }}>{verseTitle}</strong>}
          <span style={{ whiteSpace: "pre-wrap" }}>{verseLines.join("\n")}</span>
          {!verseOwn && <span style={{ display: "block", fontSize: 11.5, color: C.muted, marginTop: 3 }}>Our verse for this occasion</span>}
        </div>
      ))}

      {/* The cover: one of ours, or their own photo — change or remove it. */}
      <Row label="Cover photo" editing={editing === "cover"} actions={(
        <span style={{ display: "flex", gap: 6 }}>
          {editBtn("cover", "Change")}
          {cover?.photoUrl && <button type="button" style={small} onClick={() => onTokens((t) => ({ ...t, cover: null }))}><Trash2 size={12} /> Remove</button>}
        </span>
      )}>
        {editing === "cover" ? (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(64px, 1fr))", gap: 7 }}>
              {coverChoices.map((c, i) => {
                const on = cover?.id ? cover.id === c.id : !cover && i === 0;
                return (
                  <button key={c.id} type="button" title={c.alt} onClick={() => onTokens((t) => ({ ...t, cover: i === 0 ? null : { id: c.id } }))}
                    style={{ padding: 0, border: on ? `2.5px solid ${C.heart}` : `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden", aspectRatio: "3 / 4", cursor: "pointer", background: "#eee" }}>
                    <img src={c.thumb} alt={c.alt} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  </button>
                );
              })}
              <button type="button" disabled={uploading} onClick={() => pickFile(coverFile)}
                style={{ border: cover?.photoUrl ? `2.5px solid ${C.heart}` : `1px dashed ${C.muted}`, borderRadius: 10, overflow: "hidden", aspectRatio: "3 / 4", cursor: "pointer", background: "#fff", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, color: C.ink, padding: 0 }}>
                {uploading ? <Loader2 size={16} className="spin" /> : cover?.photoUrl
                  ? <img src={cover.photoUrl} alt="Your cover" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  : <span style={{ display: "grid", placeItems: "center", gap: 3 }}>{canPhotos ? <ImagePlus size={16} /> : <Lock size={14} />}Upload</span>}
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" style={{ ...small, background: C.heart, color: "#fff", borderColor: "transparent" }} onClick={() => setEditing(null)}><Check size={12} /> Done</button>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {coverThumb && <img src={coverThumb} alt="" style={{ width: 54, height: 72, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />}
            <span style={{ fontSize: 13, color: C.muted }}>{cover?.photoUrl ? "Your own photo" : "One of our photos"}</span>
          </div>
        )}
      </Row>

      {/* The photo inside, with the message — replace, remove or add one. */}
      <Row label="Photo inside the card" actions={photo ? (
        <span style={{ display: "flex", gap: 6 }}>
          <button type="button" style={small} disabled={uploading} onClick={() => pickFile(photoFile)}><RefreshCw size={12} /> Replace</button>
          <button type="button" style={small} onClick={() => onTokens((t) => ({ ...t, media: { ...(t.media || {}), photoUrl: null } }))}><Trash2 size={12} /> Remove</button>
        </span>
      ) : (
        <button type="button" style={small} disabled={uploading} onClick={() => pickFile(photoFile)}>
          {canPhotos ? <ImagePlus size={12} /> : <Lock size={12} />} Add a photo
        </button>
      )}>
        {uploading && <span style={{ fontSize: 12, color: C.muted, display: "inline-flex", gap: 6, alignItems: "center" }}><Loader2 size={13} className="spin" /> Uploading…</span>}
        {!uploading && (photo
          ? <img src={photo} alt="Inside the card" style={{ width: 90, height: 90, objectFit: "cover", borderRadius: 10, border: `1px solid ${C.line}`, display: "block" }} />
          : <span style={{ fontSize: 13, color: C.muted }}>No photo inside</span>)}
      </Row>

      <input ref={coverFile} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={(e) => { onUpload?.("cover", Array.from(e.target.files || [])); e.target.value = ""; }} />
      <input ref={photoFile} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={(e) => { onUpload?.("photo", Array.from(e.target.files || [])); e.target.value = ""; }} />
    </div>
  );
}
