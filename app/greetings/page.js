import Link from "next/link";
import { ArrowRight, Sparkles, Clapperboard, Play } from "lucide-react";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import OccasionCardArt from "@/components/greetings/OccasionCardArt";
import { cardMotif } from "@/lib/design/showcase";
import { OCCASIONS } from "@/lib/greetings/occasions";
import { FILMS } from "@/lib/greetings/films";
import { C } from "@/lib/theme";
import "@/app/greetings.css";

/* ══════════════════════════════════════════════════════════════════════
   THE GREETINGS PORTAL — landing page.

   A separate front door from the invitation homepage (app/page.js),
   reached from the toggle in the header (components/Nav.js). Same
   no-templates promise, much smaller product: one message, one
   recipient, no guest list — see lib/design/greeting-tokens.js and
   app/greetings/create/page.js.
   ══════════════════════════════════════════════════════════════════════ */
export const metadata = {
  title: "Greeting Cards — Welcvm",
  description: "A personal, animated greeting card for any occasion — Christmas, Diwali, Onam, a birthday, a thank you. Written for the one person it's going to.",
};

export default function GreetingsLanding() {
  return (
    <>
      <Nav />
      <main style={{ background: C.paper, minHeight: "100vh" }}>
        <section className="g-hero wrap">
          <p style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: C.gold, marginBottom: 14 }}>
            <Sparkles size={13} /> Greeting Cards
          </p>
          <h1 className="display">One card, one person, said properly</h1>
          <p>
            Not an invitation — a message. Pick the occasion, say who it&rsquo;s for and what
            you want to say, and it opens as a small animated card made for exactly that.
          </p>
        </section>

        {/* ── The 3D film cards (lib/greetings/films.js) ── */}
        <div className="wrap">
          <div className={Object.keys(FILMS).length > 1 ? "g-film-grid" : undefined}>
          {Object.values(FILMS).map((f) => (
            <section key={f.occasion} className="g-film-feature">
              <a className="g-film-feature-media" href={`/demo/film/${f.occasion}`} target="_blank" rel="noreferrer" aria-label={`Watch the ${f.name} demo`}>
                <video src={f.preview} poster={f.poster} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
                <span className="g-new-badge">New</span>
                <span className="g-film-play"><Play size={18} fill="currentColor" /></span>
              </a>
              <div className="g-film-feature-body">
                <p className="g-film-kicker"><Clapperboard size={14} /> {f.label}</p>
                <h2 className="display">{f.name}</h2>
                <p className="g-film-copy">
                  {f.tag} Same card you design — cover, verse and letter — with their name written into the film around it.
                </p>
                <div className="g-film-actions">
                  <Link href={`/greetings/create?occasion=${f.occasion}&format=film`} className="btn btn-primary">
                    Create yours <ArrowRight size={14} />
                  </Link>
                  <a href={`/demo/film/${f.occasion}`} target="_blank" rel="noreferrer" className="btn btn-ghost">
                    <Play size={13} /> Watch the demo
                  </a>
                </div>
              </div>
            </section>
          ))}
          </div>
        </div>

        <div className="wrap">
          <div className="g-grid">
            {OCCASIONS.map((o) => (
              <Link key={o.slug} href={`/greetings/create?occasion=${o.slug}`} className="g-card">
                <OccasionCardArt occasion={o} motifUrl={cardMotif(o.motif, o.palette.accent)} />
                <div className="g-card-body">
                  <p className="g-card-tag">{o.tag}</p>
                  <span className="g-card-cta" style={{ color: C.heart }}>
                    Create a card <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
