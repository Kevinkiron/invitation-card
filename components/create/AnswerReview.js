"use client";

import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, ListChecks, Plus, Trash2, Loader2, ImagePlus } from "lucide-react";
import { uploadPhotos } from "@/lib/photos";
import { C } from "@/lib/theme";

/* ══════════════════════════════════════════════════════════════════════
   CHECK YOUR ANSWERS — the last step of the invitation chat
   (app/create/page.js), above "Pay & publish".

   Everything the chat collected, laid out as a plain form the host can
   correct directly — a misspelt name, a missing reception date, a
   hashtag saved as "Skip" — and every photo with where it sits on the
   page (main photo, beside a story chapter, in the gallery, behind the
   closing), so a picture in the wrong place is one tap to move. Every
   change goes straight into the same tokens the preview renders, so the
   phone beside it updates as they type, and the link they create is
   exactly what they checked.

   Works for both shapes the chat produces: a wedding (tokens.couple)
   and every other celebration (tokens.host).
   ══════════════════════════════════════════════════════════════════════ */

const get = (o, path) => path.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
function set(o, path, value) {
  const [k, ...rest] = path.split(".");
  const base = Array.isArray(o) ? [...o] : { ...(o || {}) };
  base[k] = rest.length ? set(base[k], rest.join("."), value) : value;
  return base;
}

/* ── where each photo is ── */
function photoList(media, slots) {
  const out = [];
  if (media.heroImageUrl) out.push({ url: media.heroImageUrl, where: "hero" });
  for (let i = 0; i < slots; i++) {
    const u = media.storyImages?.[i];
    if (u) out.push({ url: u, where: `story:${i}` });
  }
  (media.galleryImages || []).forEach((u) => u && out.push({ url: u, where: "gallery" }));
  if (media.closingImage) out.push({ url: media.closingImage, where: "closing" });
  return out;
}

/* Move one photo. Putting it where another photo already is swaps them
   (the other one goes where this one was, or to the gallery). */
export function movePhoto(media, url, from, to) {
  const m = { ...media, storyImages: [...(media.storyImages || [])], galleryImages: [...(media.galleryImages || [])] };
  const take = (w) => {
    if (w === "hero") { const u = m.heroImageUrl; m.heroImageUrl = null; return u; }
    if (w === "closing") { const u = m.closingImage; m.closingImage = null; return u; }
    if (w === "gallery") { m.galleryImages = m.galleryImages.filter((u) => u !== url); return null; }
    const i = Number(w.split(":")[1]); const u = m.storyImages[i]; m.storyImages[i] = null; return u;
  };
  const put = (w, u) => {
    if (w === "hero") m.heroImageUrl = u;
    else if (w === "closing") m.closingImage = u;
    else if (w === "gallery") m.galleryImages.push(u);
    else { const i = Number(w.split(":")[1]); while (m.storyImages.length < i) m.storyImages.push(null); m.storyImages[i] = u; }
  };
  take(from);
  if (to !== "remove") {
    const prev = to === "gallery" ? null : take(to);
    put(to, url);
    if (prev && prev !== url) put(from === "gallery" ? "gallery" : from, prev);
  }
  while (m.storyImages.length && !m.storyImages[m.storyImages.length - 1]) m.storyImages.pop();
  return m;
}

const label = { fontSize: 11.5, fontWeight: 700, color: C.muted, display: "block", marginBottom: 4 };
const input = {
  width: "100%", boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10,
  padding: "8px 10px", fontSize: 13.5, fontFamily: "inherit", background: "#fff", color: C.ink,
};

function Field({ tokens, onChange, path, title, multiline = false, type = "text", placeholder = "" }) {
  const v = get(tokens, path) ?? "";
  const common = {
    value: v, placeholder,
    onChange: (e) => onChange((t) => set(t, path, e.target.value)),
    style: { ...input, ...(multiline ? { minHeight: 72, resize: "vertical", lineHeight: 1.45 } : {}) },
  };
  return (
    <label style={{ display: "block", marginBottom: 10 }}>
      <span style={label}>{title}</span>
      {multiline ? <textarea {...common} rows={3} /> : <input type={type} {...common} />}
    </label>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 12, marginTop: 12 }}>
      <p style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: C.ink, margin: "0 0 10px" }}>{title}</p>
      {children}
    </div>
  );
}

const two = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 10px" };

export default function AnswerReview({ tokens, onChange, userId, canPhotos, needPhotos, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef(null);
  const wedding = Boolean(tokens?.couple) || tokens?.eventKind === "wedding";
  const events = (tokens?.events || []).filter(Boolean);
  const story = tokens?.story || [];
  const media = tokens?.media || {};
  const slots = Math.max(story.length, (media.storyImages || []).length);
  const photos = photoList(media, slots);

  const places = [
    ["hero", "Main photo (top of the page)"],
    ...Array.from({ length: slots }, (_, i) => [`story:${i}`, `Beside story ${i + 1}${story[i]?.title ? ` — ${story[i].title}` : ""}`]),
    ["gallery", "Gallery"],
    ["closing", "Closing photo (at the end)"],
    ["remove", "Remove from the page"],
  ];

  async function addPhotos(files) {
    const list = Array.from(files || []);
    if (!list.length || !userId) return;
    setUploading(true); setErr("");
    try {
      const { urls, errors } = await uploadPhotos(list, userId);
      if (urls.length) onChange((t) => ({ ...t, media: { ...(t.media || {}), galleryImages: [...(t.media?.galleryImages || []), ...urls] } }));
      if (errors.length) setErr(errors.join(" "));
    } catch (e) {
      setErr(e.message || "Those photos could not be uploaded.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, background: "#fffdf9", marginBottom: 14 }}>
      <button type="button" onClick={() => setOpen((o) => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 9, padding: "12px 14px", background: "none", border: 0, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
        <ListChecks size={16} color={C.heart} />
        <span style={{ flex: 1 }}>
          <strong style={{ fontSize: 14, color: C.ink }}>Check your answers</strong>
          <span style={{ display: "block", fontSize: 12, color: C.muted }}>Fix anything here, and move photos to the right place — the preview updates as you go.</span>
        </span>
        {open ? <ChevronUp size={16} color={C.muted} /> : <ChevronDown size={16} color={C.muted} />}
      </button>

      {open && (
        <div style={{ padding: "0 14px 14px" }}>
          {wedding ? (
            <Section title="The couple">
              <div style={two}>
                <Field tokens={tokens} onChange={onChange} path="couple.bride" title="Bride" />
                <Field tokens={tokens} onChange={onChange} path="couple.groom" title="Groom" />
                <Field tokens={tokens} onChange={onChange} path="couple.brideFullName" title="Bride's full name" />
                <Field tokens={tokens} onChange={onChange} path="couple.groomFullName" title="Groom's full name" />
              </div>
              <Field tokens={tokens} onChange={onChange} path="couple.hosts" title="Hosted by" />
              <Field tokens={tokens} onChange={onChange} path="couple.brideIntro" title="About the bride" multiline />
              <Field tokens={tokens} onChange={onChange} path="couple.groomIntro" title="About the groom" multiline />
            </Section>
          ) : (
            <Section title="Who it's for">
              <div style={two}>
                <Field tokens={tokens} onChange={onChange} path="host.name" title="Name" />
                <Field tokens={tokens} onChange={onChange} path="host.age" title="Age / milestone" />
              </div>
              <Field tokens={tokens} onChange={onChange} path="host.hosts" title="Hosted by" />
              <Field tokens={tokens} onChange={onChange} path="host.intro" title="A line about them" multiline />
            </Section>
          )}

          <Section title="The invitation">
            <Field tokens={tokens} onChange={onChange} path="invitation.displayDate" title="Date shown on the invitation" placeholder="15 January 2027" />
            <Field tokens={tokens} onChange={onChange} path="invitation.message" title="Invitation message" multiline />
            {wedding && <Field tokens={tokens} onChange={onChange} path="invitation.deityLine" title="Line at the top (blessing)" />}
            <Field tokens={tokens} onChange={onChange} path="invitation.thankYouNote" title="Thank-you note" />
          </Section>

          {events.length > 0 && (
            <Section title="Events">
              {(tokens.events || []).map((e, i) => e && (
                <div key={e.id || i} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 10px 0", marginBottom: 10, background: "#fff" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}><Field tokens={tokens} onChange={onChange} path={`events.${i}.name`} title="Event" /></div>
                    <button type="button" title="Remove this event" onClick={() => onChange((t) => ({ ...t, events: (t.events || []).filter((_, k) => k !== i) }))}
                      style={{ marginTop: 20, border: 0, background: "none", cursor: "pointer", color: C.muted, padding: 6 }}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div style={two}>
                    <Field tokens={tokens} onChange={onChange} path={`events.${i}.date`} title="Date" type="date" />
                    <Field tokens={tokens} onChange={onChange} path={`events.${i}.time`} title="Time" type="time" />
                  </div>
                  <Field tokens={tokens} onChange={onChange} path={`events.${i}.venue`} title="Venue" />
                  <Field tokens={tokens} onChange={onChange} path={`events.${i}.address`} title="Address" />
                  <Field tokens={tokens} onChange={onChange} path={`events.${i}.description`} title="About this event" multiline />
                </div>
              ))}
            </Section>
          )}

          <Section title="Venue & map">
            <Field tokens={tokens} onChange={onChange} path="venue.name" title="Venue" />
            <div style={two}>
              <Field tokens={tokens} onChange={onChange} path="venue.address" title="Address" />
              <Field tokens={tokens} onChange={onChange} path="venue.city" title="City" />
            </div>
            <Field tokens={tokens} onChange={onChange} path="venue.mapLink" title="Google Maps link" placeholder="https://maps.app.goo.gl/…" />
          </Section>

          {story.length > 0 && (
            <Section title="Your story">
              {story.map((s, i) => (
                <div key={s?.id || i}>
                  <Field tokens={tokens} onChange={onChange} path={`story.${i}.title`} title={`Chapter ${i + 1} title`} />
                  <Field tokens={tokens} onChange={onChange} path={`story.${i}.${s && "body" in s && !("description" in s) ? "body" : "description"}`} title={`Chapter ${i + 1}`} multiline />
                </div>
              ))}
            </Section>
          )}

          <Section title="Extras">
            <div style={two}>
              <Field tokens={tokens} onChange={onChange} path="social.hashtag" title="Hashtag" placeholder="Leave empty for none" />
              <Field tokens={tokens} onChange={onChange} path="social.instagram" title="Instagram" placeholder="Leave empty for none" />
            </div>
          </Section>

          <Section title={`Photos (${photos.length})`}>
            {photos.length === 0 && <p style={{ fontSize: 12.5, color: C.muted, margin: "0 0 10px" }}>No photos yet — the invitation uses our pictures.</p>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: 10 }}>
              {photos.map((p) => (
                <div key={`${p.where}-${p.url}`} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, overflow: "hidden" }}>
                  <img src={p.url} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block" }} />
                  <select value={p.where} aria-label="Where this photo goes"
                    onChange={(e) => onChange((t) => ({ ...t, media: movePhoto(t.media || {}, p.url, p.where, e.target.value) }))}
                    style={{ width: "100%", border: 0, borderTop: `1px solid ${C.line}`, padding: "7px 6px", fontSize: 11.5, fontFamily: "inherit", background: "#fff", color: C.ink }}>
                    {places.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} disabled={uploading}
              onClick={() => (canPhotos ? fileRef.current?.click() : needPhotos?.(() => fileRef.current?.click()))}>
              {uploading ? <Loader2 size={13} className="spin" /> : photos.length ? <Plus size={13} /> : <ImagePlus size={13} />} {uploading ? "Uploading…" : "Add photos"}
            </button>
            {err && <p role="alert" style={{ fontSize: 12, color: "#9b2c1f", margin: "8px 0 0" }}>{err}</p>}
          </Section>
        </div>
      )}
    </div>
  );
}
