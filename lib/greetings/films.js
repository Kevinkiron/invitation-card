/* ══════════════════════════════════════════════════════════════════════
   FILM CARDS — the 3D video greeting cards.

   A film card is an ordinary greeting card (kind "greeting", same
   wizard, same card, same price, same /g/ link) whose tokens carry
   `format: "film"` — the only difference is the film around it: the
   sender switches it on or off on the wizard's last step. Instead of the envelope and the little book
   (components/GreetingCard.js) the recipient gets a short 3D film they
   can tap around in, ending on a card with their own name, the sender's
   name and the sender's message on it.

   The film itself is a self-contained page under public/cards/<dir>/
   (index.html + media/): it reads `?to=&from=&msg=` from its own URL,
   so components/greetings/FilmCard.js only has to put those three on
   the link. Framed by FilmCard (`host=welcvm`), the film does not show
   its own closing card: it asks FilmCard to show the card the sender
   built — our greeting card (components/GreetingCard.js), cover, verse
   and letter — over the opened envelope. Nothing about a film is stored except `format: "film"` —
   the names and the message come from the same tokens every card has.

   One entry per occasion that has a film: Christmas (a 3D story you tap
   around in) and New Year (a short film, then midnight in an old town
   square in live 3D: two children, their sparklers and the fireworks).
   `pitch` is the one line on the wizard's "add the film" row; `howTo`
   the note under the create page's phone.
   ══════════════════════════════════════════════════════════════════════ */

export const FILMS = {
  christmas: {
    occasion: "christmas",
    name: "Christmas 3D film",
    label: "3D video card",
    tag: "Your Christmas card can now arrive inside a little 3D story they tap and explore — Santa, the elves, the tree — and it ends on your card.",
    src: "/cards/christmas-film/index.html",
    preview: "/cards/christmas-film/media/preview.mp4",
    poster: "/cards/christmas-film/media/preview.jpg",
    demo: { to: "Anna", from: "Rahul & Meera" },
    pitch: "The card arrives inside a short 3D story they can tap around in.",
    howTo: "tap Begin, then Santa, the elves, the tree, and the gift to open your card.",
  },
  "new-year": {
    occasion: "new-year",
    name: "New Year 3D film",
    label: "3D video card",
    tag: "A short winter film, then midnight in an old town square in live 3D — two children with sparklers, the countdown in the sky. They tap to light the sparklers (or wait for zero), the sky fills with fireworks, and your card arrives.",
    src: "/cards/new-year-film/index.html",
    preview: "/cards/new-year-film/media/preview.mp4",
    poster: "/cards/new-year-film/media/preview.jpg",
    demo: { to: "Anna", from: "Rahul & Meera" },
    pitch: "The card arrives after a short film and a 3D midnight they can play with — sparklers, a countdown and fireworks.",
    howTo: "tap Begin; after the film, tap each child to light their sparklers (or wait for midnight) and your card arrives with the fireworks.",
  },
};

/** The film for an occasion slug, if it has one. */
export function filmFor(slug) {
  return FILMS[slug] || null;
}

/** The film these card tokens should play, or null for a classic card. */
export function cardFilm(tokens) {
  return tokens?.format === "film" ? filmFor(tokens?.occasion) : null;
}

/** The film page with the card's names and message on its link. */
export function filmUrl(film, { to = "", from = "", message = "" } = {}, hosted = false) {
  if (!film) return "";
  const q = new URLSearchParams();
  if (to) q.set("to", String(to).slice(0, 40));
  if (from) q.set("from", String(from).slice(0, 60));
  if (message) q.set("msg", String(message).slice(0, 600));
  /* the film hands its closing card to our page (FilmCard.js) */
  if (hosted) q.set("host", "welcvm");
  const s = q.toString();
  return s ? `${film.src}?${s}` : film.src;
}
