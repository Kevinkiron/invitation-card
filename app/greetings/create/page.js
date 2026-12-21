"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Send, Check, CreditCard, Lock, ShieldCheck, Loader2, Paperclip, Music,
  X as XIcon, Sparkles, RefreshCw, Pencil, Copy, ExternalLink, MessageCircle, Play, Pause, Upload, Clapperboard, Mail,
} from "lucide-react";
import { GREETING_TRACKS, trackUrl } from "@/lib/music/tracks";
import Nav from "@/components/Nav";
import PhoneFrame from "@/components/PhoneFrame";
import GreetingCard from "@/components/GreetingCard";
import FilmCard from "@/components/greetings/FilmCard";
import { filmFor, cardFilm } from "@/lib/greetings/films";
import { useAuth } from "@/components/AuthProvider";
import { Loading, Banner } from "@/components/ui";
import { C, money } from "@/lib/theme";
import { LockedFeature, UnlockDialog, PriceSummary } from "@/components/AddonLock";
import { priceOf, ADDON_PRICE } from "@/lib/pricing";
import { payAndPublish, confirmPayment, resumePendingPayment } from "@/lib/checkout";
import { OCCASIONS, getOccasion } from "@/lib/greetings/occasions";
import { emptyGreetingTokens, greetingProgress, greetingPublishable } from "@/lib/design/greeting-tokens";
import { uploadPhoto, describeFile } from "@/lib/photos";
import { uploadAudio, describeAudioFile } from "@/lib/music/upload";
import { whatsappHref, SITE_URL, warmPreview } from "@/lib/share";
import AgreeTerms from "@/components/AgreeTerms";
import CouponBox from "@/components/CouponBox";
import GreetingReview, { AnswerEditor, ANSWER_FIELDS, answerValue } from "@/components/create/GreetingReview";
import { BACKGROUNDS, backgroundCss, backgroundIsLight } from "@/lib/greetings/backgrounds";
import { INKS, FONTS } from "@/lib/greetings/card-style";
import { coverOptions } from "@/lib/greetings/covers";
import { cardWords } from "@/lib/greetings/verses";
import { cardTheme } from "@/lib/greetings/card-themes";
import "@/app/greetings.css";

/* ══════════════════════════════════════════════════════════════════════
   GREETING CARD WIZARD

   No AI here — deliberately. A greeting card is occasion + to + from +
   message + two optional uploads, which is small enough to just ask for
   directly rather than route through a model. Kevin's scope for this
   feature: "Just the landing page and the creation of greetings going
   forward" — same chat-style chrome as app/create/page.js (ai-wrap,
   chat-msg, ai-chips, ai-input-row) so it feels like the same product,
   but the steps are a fixed script, not a conversation with a model on
   the other end.

   Publishing skips invitation_events entirely: a greeting card has no
   RSVP, no guest list, nothing to schedule — see lib/design/
   greeting-tokens.js and Kevin's answer #2 ("Just greeting card just
   that only"). The result is a `/g/{slug}` link, not `/manage/{id}` —
   answer #4 scoped this feature to creation only, not the dashboard.
   ══════════════════════════════════════════════════════════════════════ */

const STEPS = ["to", "from", "message", "verse", "cover", "style", "extras", "done"];
const STEP = (name) => STEPS.indexOf(name);

function isDark(hex) {
  const h = String(hex || "").replace("#", "");
  if (h.length < 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
}

export default function GreetingCreatePage() {
  const router = useRouter();
  const { session, ready } = useAuth();

  /* Always start empty — occasion-picker chips, step -1 — and only look at
     `?occasion=` after mount, in a useEffect. This mirrors app/create/
     page.js's own `?event=`/`?template=` handling (window.location.search
     read inside useEffect, never as an initial useState value): reading
     the query string during render, even guarded by `typeof window`,
     produces different HTML on the server prerender pass than on the
     client and forces this page out of static prerendering — exactly
     the "should be wrapped in a suspense boundary" build failure that
     useSearchParams() hit here. This page is "use client" anyway, so
     nothing is lost by resolving the occasion one tick after mount. */
  const [occasion, setOccasion] = useState(null);
  const [tokens, setTokens] = useState(() => emptyGreetingTokens(null));
  const [stepIdx, setStepIdx] = useState(-1); // -1 = still picking an occasion
  const [messages, setMessages] = useState(() => [
    { role: "assistant", content: "Which occasion is this card for?" },
  ]);
  const autoStarted = useRef(false);
  const [input, setInput] = useState("");
  const isDev = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_BYPASS_PAYMENT === "true";
  /* ₹25 add-ons unlocked for this card (lib/pricing.js): photos, music
     and the sender's own colours. Merged into the tokens for the preview
     and when publishing. */
  const [addons, setAddons] = useState([]);
  const [unlocking, setUnlocking] = useState(null);
  const afterUnlock = useRef(null);
  const can = (id) => addons.includes(id);
  function requireAddon(id, then) {
    if (can(id)) { then?.(); return; }
    if (isDev) {
      confirmUnlock(id);
      return;
    }
    afterUnlock.current = then || null;
    setUnlocking(id);
  }
  function confirmUnlock(id) {
    setAddons((a) => (a.includes(id) ? a : [...a, id]));
    setUnlocking(null);
    const then = afterUnlock.current;
    afterUnlock.current = null;
    then?.();
  }
  const [publishing, setPublishing] = useState(false);
  /* A coupon from the admin panel (components/CouponBox.js). */
  const [coupon, setCoupon] = useState(null);
  const [agreed, setAgreed] = useState(() => isDev); // the Terms box above Pay
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState(null); // { slug }
  /* Paid but not yet published (lib/checkout.js) — "Try again" finishes it. */
  const [paidPending, setPaidPending] = useState(null);
  const [copied, setCopied] = useState(false);

  const photoRef = useRef(null);
  const coverRef = useRef(null);
  const audioRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  /* Same redirect app/create/page.js does for itself: without this, an
     empty session just sat on `if (!ready || !session) return <Loading />`
     forever with nothing to ever move it off that screen — clicking a
     card on /greetings and landing on a stuck spinner was exactly this
     missing effect, not a slow request. */
  useEffect(() => {
    if (ready && !session) {
      const qs = typeof window !== "undefined" ? window.location.search : "";
      router.replace(`/login?redirect=${encodeURIComponent(`/greetings/create${qs}`)}`);
    }
  }, [ready, session, router]);

  const progress = greetingProgress(tokens);
  const step = STEPS[Math.max(stepIdx, 0)];
  const film = cardFilm(tokens);
  /* A film card's phone shows the film, or — while the sender designs
     the card it ends on — that card, turned to the page being edited. */
  const designing = ["verse", "cover", "style", "extras"].includes(step);
  const [filmTab, setFilmTab] = useState("film");
  useEffect(() => { setFilmTab(designing ? "card" : "film"); }, [designing]);

  /* The card is the same card either way; an occasion with a film
     (lib/greetings/films.js) can also have it arrive inside that film —
     an option on the last step ("extras"), or already on when the sender
     came from the film banner on /greetings (`?format=film`). */
  function pickOccasion(o, fromChip = true, format = null) {
    const fmt = filmFor(o.slug) && format === "film" ? "film" : null;
    setOccasion(o);
    setTokens(emptyGreetingTokens(o, fmt));
    setMessages((m) => (fromChip ? [...m, { role: "user", content: o.name }] : m).concat({
      role: "assistant",
      content: fmt === "film"
        ? `A ${o.name.toLowerCase()} card that arrives inside the ${filmFor(o.slug).name} — lovely. Who is it for?`
        : `A ${o.name.toLowerCase()} card — lovely. Who is it for?`,
    }));
    setStepIdx(0);
  }

  /* The 3D film on or off. The film plays its own soundtrack, so a card
     in a film carries no music of its own. */
  function setFilm(on) {
    setTokens((t) => {
      if (on) return { ...t, format: "film", media: { ...t.media, musicUrl: null, musicTrackId: null, musicLabel: null } };
      const { format, ...rest } = t;
      return rest;
    });
    if (on) { previewRef.current?.pause(); setPlaying(null); }
    setFilmTab(on ? "film" : "card");
  }

  /* `?occasion=` arrives from the cards on /greetings — see comment above
     the state declarations for why this lives in an effect rather than in
     the initial state. */
  useEffect(() => {
    if (autoStarted.current || typeof window === "undefined") return;
    autoStarted.current = true;
    const qs = new URLSearchParams(window.location.search);
    const o = getOccasion(qs.get("occasion"));
    const format = qs.get("format");
    if (o) pickOccasion(o, false, format === "film" ? "film" : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* `field` ties one of the sender's bubbles to the answer it gave
     (to, from, message, verse) so the pencil on it can edit that answer. */
  function say(role, content, field) {
    setMessages((m) => [...m, field ? { role, content, field } : { role, content }]);
  }

  /* One answer changed after the fact — from the pencil on its bubble
     in the chat or from "Check your card": the card and the bubble both
     take the new words. `null` for the verse means "use ours". */
  const [editingMsg, setEditingMsg] = useState(null);
  function updateAnswer(field, text) {
    let bubble;
    if (field === "verse") {
      if (text == null) {
        setTokens((t) => ({ ...t, verse: null }));
        bubble = "Keep that verse.";
      } else {
        const [title = "", ...lines] = String(text).split("\n");
        setTokens((t) => ({ ...t, verse: { title: title.trim().slice(0, 60), lines: lines.slice(0, 8) } }));
        bubble = String(text).trim();
      }
    } else {
      const max = ANSWER_FIELDS[field]?.max || 60;
      const v = String(text || "").trim().slice(0, max);
      if (!v) return;
      setTokens((t) => ({ ...t, [field]: v }));
      bubble = v;
    }
    setMessages((m) => m.map((x) => (x.role === "user" && x.field === field ? { ...x, content: bubble } : x)));
  }

  function advance() {
    const text = input.trim();
    if (!text) return;

    if (step === "to") {
      setTokens((t) => ({ ...t, to: text.slice(0, 60) }));
      say("user", text, "to");
      say("assistant", `And who is it from?`);
      setStepIdx(1);
    } else if (step === "from") {
      setTokens((t) => ({ ...t, from: text.slice(0, 60) }));
      say("user", text, "from");
      say("assistant", `Here's a start for the message — keep it, or write your own:\n\n"${occasion?.greeting || ""}"`);
      setStepIdx(2);
    } else if (step === "message") {
      setTokens((t) => ({ ...t, message: text.slice(0, 600) }));
      say("user", text, "message");
      say("assistant", verseQuestion());
      setStepIdx(STEP("verse"));
    }
    setInput("");
  }

  function useSuggestedMessage() {
    const text = occasion?.greeting || tokens.message || "";
    setTokens((t) => ({ ...t, message: text }));
    say("user", text || "Use that as it is.", "message");
    say("assistant", verseQuestion());
    setStepIdx(STEP("verse"));
  }


  async function addPhoto(fileList) {
    const file = fileList?.[0];
    if (!file || !session?.user?.id) return;
    const problem = describeFile(file);
    if (problem) { setErr(problem); return; }
    setUploading(true);
    setErr("");
    try {
      const url = await uploadPhoto(file, session.user.id);
      setTokens((t) => ({ ...t, media: { ...t.media, photoUrl: url } }));
      say("assistant", "Got the photo — it'll sit inside the card.");
    } catch (e) {
      setErr(e.message || "That photo did not upload.");
    } finally {
      setUploading(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  }

  async function addAudio(fileList) {
    const file = fileList?.[0];
    if (!file || !session?.user?.id) return;
    const problem = describeAudioFile(file);
    if (problem) { setErr(problem); return; }
    setUploading(true);
    setErr("");
    try {
      const url = await uploadAudio(file, session.user.id);
      setTokens((t) => ({ ...t, media: { ...t.media, musicUrl: url, musicTrackId: null, musicLabel: file.name } }));
      say("assistant", "Music added — it'll start when they open the card.");
    } catch (e) {
      setErr(e.message || "That track did not upload.");
    } finally {
      setUploading(false);
      if (audioRef.current) audioRef.current.value = "";
    }
  }

  /* The ready-made tunes (lib/music/tracks.js). Choosing one stores its
     URL exactly like an upload, so GreetingCard plays it the same way. */
  const [playing, setPlaying] = useState(null);
  const previewRef = useRef(null);
  useEffect(() => () => previewRef.current?.pause(), []);
  function chooseTrack(t) {
    setTokens((tk) => ({ ...tk, media: { ...tk.media, musicUrl: trackUrl(t.file), musicTrackId: t.id, musicLabel: t.title } }));
  }
  function previewTrack(t) {
    previewRef.current?.pause();
    if (playing === t.id) { setPlaying(null); return; }
    const el = new Audio(trackUrl(t.file));
    el.volume = 0.7;
    el.onended = () => setPlaying(null);
    el.play().catch(() => setPlaying(null));
    previewRef.current = el;
    setPlaying(t.id);
  }

  function removeMedia(key) {
    if (key === "musicUrl") { previewRef.current?.pause(); setPlaying(null); }
    setTokens((t) => ({ ...t, media: { ...t.media, [key]: null, ...(key === "musicUrl" ? { musicTrackId: null, musicLabel: null } : {}) } }));
  }

  /* ── Page one: the verse — theirs, or the occasion's own ── */
  const words = cardWords(occasion?.slug, occasion?.name);
  function verseQuestion() {
    return `Page one of the card has a little verse. This is the one we wrote for ${occasion?.name || "it"}:\n\n${words.title}\n${words.verse.join("\n")}\n\nKeep it, or write your own below.`;
  }
  function editVerse(patch) {
    setTokens((t) => ({ ...t, verse: { title: t.verse?.title || "", lines: t.verse?.lines || [], ...patch } }));
  }
  function confirmVerse(keep) {
    const own = (tokens.verse?.lines || []).some((l) => l.trim()) || tokens.verse?.title?.trim();
    if (keep || !own) {
      setTokens((t) => ({ ...t, verse: null }));
      say("user", "Keep that verse.", "verse");
    } else {
      say("user", [tokens.verse.title, ...(tokens.verse.lines || [])].filter((l) => l && l.trim()).join("\n"), "verse");
    }
    say("assistant", "Now choose a photo for the front of the card — or upload one of your own.");
    setStepIdx(STEP("cover"));
  }

  /* ── The cover photo ── */
  async function uploadCover(fileList) {
    const file = fileList?.[0];
    if (!file || !session?.user?.id) return;
    const problem = describeFile(file);
    if (problem) { setErr(problem); return; }
    setUploading(true);
    setErr("");
    try {
      const url = await uploadPhoto(file, session.user.id);
      setTokens((t) => ({ ...t, cover: { photoUrl: url } }));
    } catch (e) {
      setErr(e.message || "That photo did not upload.");
    } finally {
      setUploading(false);
      if (coverRef.current) coverRef.current.value = "";
    }
  }
  function confirmCover() {
    const c = tokens.cover;
    say("user", c?.photoUrl ? "My own photo" : c?.id ? (coverOptions(occasion?.slug).find((x) => x.id === c.id)?.alt || "That one") : "The first one is perfect");
    say("assistant", "Last bit of styling: the paper colour inside the card, the text colour and a font. Tap to try them on the preview.");
    setStepIdx(STEP("style"));
  }

  /* ── Inside the card: paper colour, text colour, font ── */
  function pickBackground(bg) {
    setTokens((t) => ({ ...t, background: bg ? { id: bg.id, from: bg.from, to: bg.to } : null }));
  }
  function pickLook(patch) {
    setTokens((t) => ({ ...t, style: { ...(t.style || {}), ...patch } }));
  }
  function confirmStyle() {
    const bg = tokens.background;
    const paper = !bg ? "Classic paper" : bg.id === "custom" ? "My own colours" : (BACKGROUNDS.find((b) => b.id === bg.id)?.name || "That colour");
    const ink = INKS.find((i) => i.id === tokens.style?.ink)?.name;
    const font = FONTS.find((f) => f.id === tokens.style?.font)?.name;
    say("user", [paper, ink && `${ink} text`, font && `${font} font`].filter(Boolean).join(", "));
    say("assistant", filmFor(occasion?.slug)
      ? `You can add a photo or a little music if you'd like — or send the card inside the ${filmFor(occasion.slug).name}. Or just publish it as is.`
      : "You can add a photo or a little music if you'd like, or just publish it as is.");
    setStepIdx(STEP("extras"));
  }

  function goToReview() {
    say("assistant", "Your card is ready — check the total and publish it.");
    setStepIdx(STEP("done"));
  }

  async function publish() {
    if (!agreed) { setErr("Please tick the box to agree to the Terms & Conditions before paying."); return; }
    if (!session?.user?.id) return;
    setPublishing(true);
    setErr("");
    try {
      const title = `A ${occasion?.name || "Greeting"} ${film ? "film " : ""}card for ${tokens.to || "someone lovely"}`;
      /* Razorpay first; the server publishes only once the payment is
         verified (lib/checkout.js → app/api/payments/*). No events: a
         greeting card has nothing for anyone to RSVP to. */
      const inv = await payAndPublish({
        session, kind: "greeting", addons, title, chat: messages, coupon: coupon?.code || null,
        design_config: { v: 3, kind: "greeting", tokens: { ...tokens, addons } },
        description: `${occasion?.name || "Greeting"} card`,
      });
      setPaidPending(null);
      setResult({ slug: inv.slug });
    } catch (e) {
      failed(e);
    }
  }

  function failed(e) {
    if (e.coupon) setCoupon(null);
    if (e.pending) {
      setPaidPending(e.pending);
      setErr(`Your payment went through, but the card is not published yet: ${e.message} Tap "Finish publishing" — you will not be charged again.`);
    } else if (!e.cancelled) {
      setErr(`Could not publish: ${e.message || "unknown error"} Your card is still here.`);
    }
    setPublishing(false);
  }

  async function finishPublishing() {
    if (!paidPending) return;
    setPublishing(true);
    setErr("");
    try {
      const inv = await confirmPayment(session, paidPending);
      setPaidPending(null);
      setResult({ slug: inv.slug });
    } catch (e) {
      failed(e);
    }
  }

  /* Came back after paying (a reload, a closed tab) before the card was
     published? Finish it now. */
  useEffect(() => {
    if (!session?.access_token) return;
    resumePendingPayment(session, "greeting")
      .then((inv) => { if (inv) setResult({ slug: inv.slug }); })
      .catch((e) => { if (e.pending) failed(e); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);


  function copyLink(url) {
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }

  /* Draw the WhatsApp preview picture now, before the link is pasted. */
  useEffect(() => { if (result?.slug) warmPreview(`/g/${result.slug}`); }, [result?.slug]);

  if (!ready || !session) return <Loading />;

  const p = tokens.palette || {};
  const shareUrl = result ? `${SITE_URL}/g/${result.slug}` : "";
  /* The same message the card's link preview is written to sit under. */
  const waLink = result
    ? whatsappHref({ design_config: { kind: "greeting", tokens } }, shareUrl)
    : "";

  return (
    <>
      <Nav />
      <main style={{ background: C.paper, minHeight: "100vh" }}>
        <div className="ai-wrap">
          {/* ── Conversation ── */}
          <section className="ai-chat-col">
            <header style={{ marginBottom: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
                <span style={{ width: 30, height: 30, borderRadius: 9, background: `linear-gradient(140deg, ${C.heart}, ${C.heartDeep})`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Sparkles size={15} color="#fff" />
                </span>
                <h1 className="display" style={{ fontSize: 24, margin: 0 }}>Make a greeting card</h1>
              </div>

              {occasion && (
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ flex: 1, height: 5, borderRadius: 999, background: "rgba(140,123,112,.16)", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%", width: `${progress}%`,
                        background: `linear-gradient(90deg, ${C.gold}, ${C.marigold})`,
                        borderRadius: 999, transition: "width .6s var(--ease)",
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: ".08em", minWidth: 78, textAlign: "right" }}>
                    {progress}% · {occasion.name}
                  </span>
                </div>
              )}
            </header>

            {err && <Banner tone="err">{err}</Banner>}

            <div className="ai-thread" ref={scrollRef}>
              {messages.map((m, i) => {
                const editable = m.role === "user" && m.field && ANSWER_FIELDS[m.field] && !result && !publishing;
                if (editable && editingMsg === i) {
                  return (
                    <div key={i} className="chat-msg" style={{ alignSelf: "flex-end", width: "min(100%, 440px)", background: "#fff", border: `1.5px solid ${C.heart}`, borderRadius: "18px 18px 5px 18px" }}>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: C.muted, marginBottom: 6 }}>Edit · {ANSWER_FIELDS[m.field].label}</div>
                      <AnswerEditor
                        field={m.field}
                        initial={answerValue(m.field, tokens, words)}
                        onSave={(v) => { updateAnswer(m.field, v); setEditingMsg(null); }}
                        onCancel={() => setEditingMsg(null)}
                        onReset={m.field === "verse" ? () => { updateAnswer("verse", null); setEditingMsg(null); } : undefined}
                      />
                    </div>
                  );
                }
                return (
                  <div key={i} style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: m.role === "user" ? "flex-end" : "flex-start" }}>
                    <div
                      className="chat-msg"
                      style={{
                        background: m.role === "user" ? C.heart : "#fff",
                        color: m.role === "user" ? "#fff" : C.ink,
                        border: m.role === "user" ? "none" : `1px solid ${C.line}`,
                        borderRadius: m.role === "user" ? "18px 18px 5px 18px" : "18px 18px 18px 5px",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {m.content}
                    </div>
                    {editable && (
                      <button type="button" onClick={() => setEditingMsg(i)}
                        style={{ marginTop: 4, display: "inline-flex", alignItems: "center", gap: 4, border: 0, background: "none", color: C.muted, fontSize: 11.5, fontWeight: 700, cursor: "pointer", padding: "2px 4px", fontFamily: "inherit" }}>
                        <Pencil size={11} /> Edit
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Occasion chips — only while none is chosen yet. */}
            {stepIdx === -1 && (
              <div className="ai-chips">
                {OCCASIONS.map((o) => (
                  <button
                    key={o.slug}
                    onClick={() => pickOccasion(o)}
                    style={{
                      border: `1px solid ${C.line}`, background: "#fff", borderRadius: 999,
                      padding: "8px 15px", fontSize: 12.5, color: C.ink, fontWeight: 700, cursor: "pointer",
                    }}
                  >
                    {o.name}
                  </button>
                ))}
              </div>
            )}

            {result ? (
              <div className="card" style={{ padding: 18 }}>
                <div style={{ display: "flex", gap: 9, alignItems: "center", marginBottom: 12 }}>
                  <span style={{ width: 24, height: 24, borderRadius: "50%", background: C.green, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Check size={14} color="#fff" />
                  </span>
                  <strong style={{ fontSize: 15 }}>Your card is live</strong>
                </div>

                <div className="g-done-link">
                  <span style={{ flex: 1 }}>{shareUrl}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyLink(shareUrl)} style={{ flexShrink: 0 }}>
                    <Copy size={13} /> {copied ? "Copied" : "Copy"}
                  </button>
                </div>

<a href={waLink} target="_blank" rel="noreferrer" className="btn btn-lg" style={{ width: "100%", justifyContent: "center", textDecoration: "none", background: "#25D366", color: "#fff", border: "none", marginBottom: 8 }}>
                  <MessageCircle size={16} /> Send on WhatsApp
                </a>

                <a href={shareUrl} target="_blank" rel="noreferrer" className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center", textDecoration: "none" }}>
                  <ExternalLink size={16} /> Open the card
                </a>

                <a href="/greetings" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center", marginTop: 8, textDecoration: "none" }}>
                  Make another card
                </a>
              </div>
            ) : step === "done" ? (
              <div className="card" style={{ padding: 18 }}>
                {/* Every answer, correctable before the link is made. */}
                <GreetingReview
                  tokens={tokens}
                  onAnswer={updateAnswer}
                  onTokens={setTokens}
                  words={words}
                  coverChoices={coverOptions(occasion?.slug)}
                  canPhotos={can("photos")}
                  requirePhotos={(then) => requireAddon("photos", then)}
                  onUpload={(kind, files) => (kind === "cover" ? uploadCover(files) : addPhoto(files))}
                  uploading={uploading}
                />

                <PriceSummary addons={addons} onAdd={(k) => requireAddon(k)} exclude={film ? ["music"] : []} kindLabel={film ? `${film.name} card` : "Greeting card"} coupon={coupon}>
                  <CouponBox session={session} kind="greeting" addons={addons} coupon={coupon} onChange={setCoupon} disabled={publishing} />
                </PriceSummary>

                {!coupon?.free && (
                  <div style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 11.5, color: C.muted, marginBottom: 12 }}>
                    <ShieldCheck size={14} color={C.green} /> <span>Secure payment by Razorpay — UPI, cards, netbanking and wallets.</span>
                  </div>
                )}

                {isDev && (
                  <div style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 12, color: "#1b5e20", background: "#e8f5e9", border: "1px solid #c8e6c9", borderRadius: 10, padding: "8px 12px", marginBottom: 12 }}>
                    <Sparkles size={14} color="#2e7d32" /> <span><strong>Dev Mode:</strong> Payment is bypassed — publishing is free.</span>
                  </div>
                )}

                {err && (
                  <div role="alert" style={{ fontSize: 12.5, lineHeight: 1.5, color: "#9b2c1f", background: "#fdecea", border: "1px solid #f5c2bb", borderRadius: 10, padding: "9px 11px", marginBottom: 10 }}>
                    {err}
                  </div>
                )}

                {paidPending && (
                  <button className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center", marginBottom: 8 }} onClick={finishPublishing} disabled={publishing}>
                    {publishing ? <><Loader2 size={16} className="spin" /> Publishing…</> : <><RefreshCw size={16} /> Finish publishing</>}
                  </button>
                )}

                {!paidPending && <AgreeTerms checked={agreed} onChange={setAgreed} />}
                {!paidPending && <button className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }} onClick={publish} disabled={publishing || !agreed} title={agreed ? undefined : "Tick the box above to continue"}>
                  {publishing ? <><Loader2 size={16} className="spin" /> Publishing…</> : coupon?.free ? <><Sparkles size={16} /> Create my link — free with coupon</> : isDev ? <><Sparkles size={16} /> Create my link (free in dev)</> : <><CreditCard size={16} /> Pay {money(coupon ? coupon.total : priceOf({ addons }))} &amp; create my link</>}
                </button>}

                <button
                  className="btn btn-ghost btn-sm"
                  style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
                  onClick={() => setStepIdx(STEP("extras"))}
                  disabled={publishing}
                >
                  <RefreshCw size={13} /> Back
                </button>
              </div>
            ) : step === "verse" ? (
              <div className="g-verse-form">
                <input
                  type="text"
                  className="g-verse-title"
                  value={tokens.verse?.title || ""}
                  onChange={(e) => editVerse({ title: e.target.value.slice(0, 60) })}
                  placeholder={words.title}
                  aria-label="Title for page one"
                />
                <textarea
                  rows={5}
                  value={(tokens.verse?.lines || []).join("\n")}
                  onChange={(e) => editVerse({ lines: e.target.value.split("\n").slice(0, 8) })}
                  placeholder={words.verse.join("\n")}
                  aria-label="Your verse, one line per line"
                />
                <p className="g-verse-hint">Up to 8 short lines. Leave it empty to keep ours.</p>
                <div className="g-verse-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => confirmVerse(true)}>Keep the default</button>
                  <button type="button" className="btn btn-primary" onClick={() => confirmVerse(false)}>
                    Use my words <Send size={14} />
                  </button>
                </div>
              </div>
            ) : step === "cover" ? (
              <div className="g-bg-picker">
                <div className="g-cover-grid" role="radiogroup" aria-label="Cover photo">
                  {coverOptions(occasion?.slug).map((c, i) => {
                    const on = tokens.cover?.id ? tokens.cover.id === c.id : !tokens.cover && i === 0;
                    return (
                      <button
                        key={c.id} type="button" role="radio" aria-checked={on}
                        className={`g-cover ${on ? "is-on" : ""}`}
                        onClick={() => setTokens((t) => ({ ...t, cover: i === 0 ? null : { id: c.id } }))}
                        title={c.alt}
                      >
                        <img src={c.thumb} alt={c.alt} loading="lazy" />
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className={`g-cover g-cover-upload ${tokens.cover?.photoUrl ? "is-on" : ""}`}
                    onClick={() => requireAddon("photos", () => coverRef.current?.click())}
                    disabled={uploading}
                  >
                    {tokens.cover?.photoUrl
                      ? <img src={tokens.cover.photoUrl} alt="Your cover photo" />
                      : <span>{uploading ? <Loader2 size={16} className="spin" /> : can("photos") ? <Paperclip size={16} /> : <Lock size={15} />}<b>Your own</b>{!can("photos") && <small style={{ fontSize: 10, fontWeight: 800 }}>+{money(ADDON_PRICE)}</small>}</span>}
                  </button>
                </div>
                <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadCover(e.target.files)} />
                <button className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }} onClick={confirmCover} disabled={uploading}>
                  Use this cover <Send size={14} />
                </button>
              </div>
            ) : step === "style" && !can("colour") ? (
              <div className="g-bg-picker">
                <LockedFeature id="colour" onUnlock={(k) => requireAddon(k)} />
                <button className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }} onClick={confirmStyle}>
                  Keep the classic look <Send size={14} />
                </button>
              </div>
            ) : step === "style" ? (
              <div className="g-bg-picker">
                <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&display=swap" />
                <p className="g-style-label">Paper colour</p>
                <div className="g-bg-grid" role="radiogroup" aria-label="Card background">
                  <button
                    type="button" role="radio" aria-checked={!tokens.background}
                    className={`g-bg-swatch is-light ${!tokens.background ? "is-on" : ""}`}
                    style={{ background: cardTheme(occasion?.slug, { name: occasion?.name }).paper || "#fbf6ee" }}
                    onClick={() => pickBackground(null)}
                  >
                    <span>Classic</span>
                  </button>
                  {BACKGROUNDS.map((b) => (
                    <button
                      key={b.id} type="button" role="radio" aria-checked={tokens.background?.id === b.id}
                      className={`g-bg-swatch ${tokens.background?.id === b.id ? "is-on" : ""} ${backgroundIsLight(b) ? "is-light" : ""}`}
                      style={{ background: backgroundCss(b) }}
                      onClick={() => pickBackground(b)}
                      title={b.name}
                    >
                      <span>{b.name}</span>
                    </button>
                  ))}
                </div>

                <div className="g-bg-custom">
                  <span className="g-bg-custom-label">Or mix your own</span>
                  <label className="g-bg-dot" title="Top colour">
                    <input
                      type="color"
                      value={tokens.background?.id === "custom" ? tokens.background.from : "#2a1236"}
                      onChange={(e) => pickBackground({ id: "custom", from: e.target.value, to: tokens.background?.id === "custom" ? tokens.background.to : "#c4776a" })}
                    />
                  </label>
                  <span className="g-bg-arrow" aria-hidden="true">→</span>
                  <label className="g-bg-dot" title="Bottom colour">
                    <input
                      type="color"
                      value={tokens.background?.id === "custom" ? tokens.background.to : "#c4776a"}
                      onChange={(e) => pickBackground({ id: "custom", from: tokens.background?.id === "custom" ? tokens.background.from : "#2a1236", to: e.target.value })}
                    />
                  </label>
                  {tokens.background?.id === "custom" && (
                    <span className="g-bg-preview" style={{ background: backgroundCss(tokens.background) }} aria-hidden="true" />
                  )}
                </div>

                <p className="g-style-label">Text colour</p>
                <div className="g-ink-row" role="radiogroup" aria-label="Text colour">
                  <button
                    type="button" role="radio" aria-checked={!tokens.style?.ink}
                    className={`g-ink g-ink-auto ${!tokens.style?.ink ? "is-on" : ""}`}
                    onClick={() => pickLook({ ink: null })}
                    title="Automatic"
                  >Auto</button>
                  {INKS.map((ink) => (
                    <button
                      key={ink.id} type="button" role="radio" aria-checked={tokens.style?.ink === ink.id}
                      className={`g-ink ${tokens.style?.ink === ink.id ? "is-on" : ""}`}
                      style={{ background: ink.hex }}
                      onClick={() => pickLook({ ink: ink.id })}
                      title={ink.name}
                      aria-label={ink.name}
                    />
                  ))}
                </div>

                <p className="g-style-label">Font</p>
                <div className="g-font-row" role="radiogroup" aria-label="Font">
                  {FONTS.map((f) => {
                    const on = (tokens.style?.font || "classic") === f.id;
                    return (
                      <button
                        key={f.id} type="button" role="radio" aria-checked={on}
                        className={`g-font ${on ? "is-on" : ""}`}
                        onClick={() => pickLook({ font: f.id })}
                      >
                        <span style={{ fontFamily: f.display, fontStyle: f.style, fontWeight: f.weight }}>Dear Anna</span>
                        <small>{f.name}</small>
                      </button>
                    );
                  })}
                </div>

                <button className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }} onClick={confirmStyle}>
                  Use this style <Send size={14} />
                </button>
              </div>
            ) : step === "extras" ? (
              <div>
                {/* Same card, delivered inside the 3D film — or not. */}
                {filmFor(occasion?.slug) && (
                  <div className={`g-optional-row g-film-row ${film ? "on" : ""}`}>
                    <span style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, background: "linear-gradient(140deg, #d9a94a, #7a1f2b)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Clapperboard size={13} color="#fff" />
                    </span>
                    <div className="g-opt-label">
                      {filmFor(occasion.slug).name} {film ? <span className="g-opt-sub">— added</span> : <span className="g-new-badge">New</span>}
                      <span className="g-opt-desc">{filmFor(occasion.slug).pitch}</span>
                    </div>
                    {film ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilm(false)} aria-label="No film"><XIcon size={13} /></button>
                    ) : (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilm(true)}>Add</button>
                    )}
                  </div>
                )}

                <div className="g-optional-row">
                  <span style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, background: `linear-gradient(140deg, ${C.heart}, ${C.heartDeep})`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Paperclip size={13} color="#fff" />
                  </span>
                  <div className="g-opt-label">
                    Photo {tokens.media.photoUrl && <span className="g-opt-sub">— added</span>}
                  </div>
                  <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => addPhoto(e.target.files)} />
                  {tokens.media.photoUrl ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeMedia("photoUrl")}><XIcon size={13} /></button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => requireAddon("photos", () => photoRef.current?.click())} disabled={uploading}>
                      {uploading ? <Loader2 size={14} className="spin" /> : can("photos") ? "Add" : <><Lock size={12} /> {money(ADDON_PRICE)}</>}
                    </button>
                  )}
                </div>

                {/* A film card plays the film's own soundtrack. */}
                {!film && (<>
                <div className="g-optional-row" style={can("music") ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, marginBottom: 0 } : undefined}>
                  <span style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, background: `linear-gradient(140deg, ${C.peacock}, ${C.ink})`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Music size={13} color="#fff" />
                  </span>
                  <div className="g-opt-label">
                    Music {tokens.media.musicLabel && <span className="g-opt-sub">— {tokens.media.musicLabel}</span>}
                  </div>
                  <input ref={audioRef} type="file" accept="audio/*" hidden onChange={(e) => addAudio(e.target.files)} />
                  {tokens.media.musicUrl ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeMedia("musicUrl")} aria-label="No music"><XIcon size={13} /></button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => requireAddon("music", () => chooseTrack(GREETING_TRACKS[0]))} disabled={uploading}>
                      {can("music") ? "Add" : <><Lock size={12} /> {money(ADDON_PRICE)}</>}
                    </button>
                  )}
                </div>
                {can("music") && (
                  <div className="g-tracks">
                    {GREETING_TRACKS.map((t) => {
                      const on = tokens.media.musicTrackId === t.id;
                      return (
                        <div key={t.id} className={`g-track ${on ? "on" : ""}`}>
                          <button type="button" className="g-track-play" onClick={() => previewTrack(t)} aria-label={playing === t.id ? `Pause ${t.title}` : `Play ${t.title}`}>
                            {playing === t.id ? <Pause size={13} /> : <Play size={13} />}
                          </button>
                          <button type="button" className="g-track-pick" onClick={() => chooseTrack(t)}>
                            <span>{t.title}</span>
                            <small>0:{String(t.seconds).padStart(2, "0")}</small>
                            {on && <Check size={14} />}
                          </button>
                        </div>
                      );
                    })}
                    <button type="button" className="g-track-up" onClick={() => audioRef.current?.click()} disabled={uploading}>
                      {uploading ? <Loader2 size={13} className="spin" /> : <Upload size={13} />}
                      {tokens.media.musicUrl && !tokens.media.musicTrackId ? "Your own track ✓ — change" : "Use your own track"}
                    </button>
                  </div>
                )}
                </>)}

                <button className="btn btn-primary btn-lg" style={{ width: "100%", justifyContent: "center" }} onClick={goToReview} disabled={uploading}>
                  Continue <Send size={14} />
                </button>
              </div>
            ) : stepIdx >= 0 ? (
              <div>
                <div className="ai-input-row">
                  {step === "message" ? (
                    <textarea
                      rows={3}
                      value={input}
                      onChange={(e) => setInput(e.target.value.slice(0, 600))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          advance();
                        }
                      }}
                      placeholder="Write your personal letter or wish (Enter to send, Shift+Enter for new line)…"
                      autoFocus
                    />
                  ) : (
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") advance(); }}
                      placeholder={
                        step === "to" ? "Their name…" :
                        "Your name…"
                      }
                      autoFocus
                    />
                  )}
                  <button type="button" className="btn btn-primary" onClick={advance} disabled={!input.trim()}>
                    <Send size={15} />
                  </button>
                </div>
                {step === "message" && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={useSuggestedMessage}>
                      <Sparkles size={13} /> Use suggested message
                    </button>
                    <span style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>
                      {input.length} / 600
                    </span>
                  </div>
                )}
              </div>
            ) : null}

          </section>

          {/* ── Live preview ── */}
          <section className="ai-preview-col">
            {film && (
              <div className="g-film-tabs" role="tablist" aria-label="Preview">
                <button type="button" role="tab" aria-selected={filmTab === "film"} className={filmTab === "film" ? "on" : ""} onClick={() => setFilmTab("film")}>
                  <Clapperboard size={13} /> The film
                </button>
                <button type="button" role="tab" aria-selected={filmTab === "card"} className={filmTab === "card" ? "on" : ""} onClick={() => setFilmTab("card")}>
                  <Mail size={13} /> The card it ends on
                </button>
              </div>
            )}
            {film && filmTab === "film" ? (
              <div className="g-film-preview">
                <PhoneFrame statusColor="#fdf6ea" statusBg="#120a07" label="Film card preview">
                  <div className="g-film-frame">
                    <FilmCard tokens={{ ...tokens, addons }} preview />
                  </div>
                </PhoneFrame>
                <p className="g-film-note">
                  This is the real film — {film.howTo}
                  {tokens.to ? "" : " Your names appear as you add them."}
                </p>
              </div>
            ) : (
            <PhoneFrame
              statusColor={isDark(p.bg) ? "#fdf6ea" : "#1b1116"}
              statusBg="transparent"
              label="Card preview"
            >
              <GreetingCard
                tokens={{
                  ...tokens,
                  message: step === "message" && input.trim() ? input.trim() : tokens.message,
                  addons,
                }}
                preview
                focusPage={step === "cover" ? 0 : step === "verse" ? 1 : 2}
              />
            </PhoneFrame>
            )}
          </section>
        </div>
      </main>
      <UnlockDialog id={unlocking} onConfirm={confirmUnlock} onClose={() => { afterUnlock.current = null; setUnlocking(null); }} />
    </>
  );
}
