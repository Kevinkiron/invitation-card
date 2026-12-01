"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import GreetingCard from "@/components/GreetingCard";
import { cardFilm, filmUrl } from "@/lib/greetings/films";
import "@/app/film-card.css";

/* ══════════════════════════════════════════════════════════════════════
   FILM CARD — the 3D video greeting card (lib/greetings/films.js).

   The film is its own page under public/cards/, framed here with the
   card's names and message on its link. It is a same-origin frame, and
   the recipient's first tap ("Begin") lands inside it, so the film's
   sound and video are allowed to start there.

   The card the film ends on is OUR greeting card — the same cover,
   verse and letter (components/GreetingCard.js) the sender styled in
   the wizard. When the letter in the film opens, the film posts
   { welcvmFilm: "card" }; the card rises over the opened envelope here.
   "Keep exploring" closes it and tells the film to go back to the room
   ("close"); "Watch again" restarts the film ("again").

   `preview` is the create page's phone: the same film, so the sender
   sees exactly what the recipient will — their names, their card.

   `cta` (the recipient's /g/ page and the demo) adds "Create your own
   card" under the card once it has risen — outside the card, never over
   the film itself, so it only appears once the story has been told —
   and afterwards as a small chip in the film's free corner.
   ══════════════════════════════════════════════════════════════════════ */
export default function FilmCard({ tokens, preview = false, cta = false }) {
  const film = cardFilm(tokens);
  const frame = useRef(null);
  const [card, setCard] = useState(false);
  /* once they have seen their card, a small "make your own" chip stays
     in the corner while they explore the room */
  const [seen, setSeen] = useState(false);

  const src = film
    ? filmUrl(film, { to: tokens?.to || (preview ? "" : "you"), from: tokens?.from || "", message: tokens?.message || "" }, true)
    : "";

  useEffect(() => { setCard(false); }, [src]);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.welcvmFilm === "card") { setCard(true); setSeen(true); }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function tell(what) {
    setCard(false);
    frame.current?.contentWindow?.postMessage({ welcvmFilm: what }, window.location.origin);
  }

  if (!film) return null;
  return (
    <div className="fc" style={{ height: preview ? "100%" : "100dvh" }}>
      <iframe
        ref={frame}
        /* a new link remounts the frame, so the preview restarts on each change */
        key={src}
        src={src}
        title={`${film.name} for ${tokens?.to || "you"}`}
        allow="autoplay; fullscreen"
        allowFullScreen
        className="fc-frame"
      />

      {cta && seen && !card && (
        <Link href={`/greetings/create?occasion=${encodeURIComponent(film.occasion)}&format=film`} className="fc-chip">
          <Sparkles size={13} /> Make your own
        </Link>
      )}

      {card && (
        <div className={`fc-card ${preview ? "fc-narrow" : ""} ${cta ? "fc-has-cta" : ""}`} role="dialog" aria-modal="true" aria-label="Your Christmas card">
          <div className="fc-actions">
            <button type="button" className="fc-btn fc-btn-gold" onClick={() => tell("close")}>Keep exploring</button>
            <button type="button" className="fc-btn" onClick={() => tell("again")}>Watch again</button>
          </div>
          <GreetingCard tokens={tokens} embedded narrow={preview} />
          {cta && (
            <Link href={`/greetings/create?occasion=${encodeURIComponent(film.occasion)}&format=film`} className="fc-cta">
              <Sparkles size={14} /> Create your own card <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
