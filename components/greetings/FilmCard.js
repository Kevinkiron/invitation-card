"use client";

import { cardFilm, filmUrl } from "@/lib/greetings/films";

/* ══════════════════════════════════════════════════════════════════════
   FILM CARD — the 3D video greeting card (lib/greetings/films.js).

   The film is its own page under public/cards/, framed here with the
   card's names and message on its link. It is a same-origin frame, and
   the recipient's first tap ("Begin") lands inside it, so the film's
   sound and video are allowed to start there.

   `preview` is the create page's phone: the same film, so the sender
   sees exactly what the recipient will — their names, their message.
   ══════════════════════════════════════════════════════════════════════ */
export default function FilmCard({ tokens, preview = false }) {
  const film = cardFilm(tokens);
  if (!film) return null;
  const src = filmUrl(film, {
    to: tokens?.to || (preview ? "" : "you"),
    from: tokens?.from || "",
    message: tokens?.message || "",
  });
  return (
    <iframe
      /* a new link remounts the frame, so the preview restarts on each change */
      key={src}
      src={src}
      title={`${film.name} for ${tokens?.to || "you"}`}
      allow="autoplay; fullscreen"
      allowFullScreen
      style={{
        display: "block", width: "100%", height: preview ? "100%" : "100dvh",
        border: 0, background: "#120a07",
      }}
    />
  );
}
