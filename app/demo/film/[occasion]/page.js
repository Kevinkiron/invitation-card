import { notFound } from "next/navigation";
import FilmCard from "@/components/greetings/FilmCard";
import { FILMS, filmFor } from "@/lib/greetings/films";
import { cardDemo } from "@/lib/demo/cards";
import { getOccasion } from "@/lib/greetings/occasions";
import { emptyGreetingTokens } from "@/lib/design/greeting-tokens";

/* /demo/film/<occasion> — a 3D film card with invented names, exactly as
   a recipient gets it: the film, then our greeting card at the end.
   Linked from the film banner on /greetings ("Watch the demo"). */

export function generateStaticParams() {
  return Object.keys(FILMS).map((occasion) => ({ occasion }));
}

export function generateMetadata({ params }) {
  const f = filmFor(params.occasion);
  if (!f) return {};
  return { title: `${f.name} — a Welcvm demo`, robots: { index: false, follow: true } };
}

export default function FilmDemoPage({ params }) {
  const f = filmFor(params.occasion);
  const o = getOccasion(params.occasion);
  if (!f || !o) notFound();
  const demo = cardDemo(params.occasion);
  const base = demo?.tokens || emptyGreetingTokens(o);
  const tokens = { ...base, format: "film", to: f.demo.to, from: f.demo.from };
  return (
    <div style={{ height: "100dvh", background: "#120a07", overflow: "hidden" }}>
      <FilmCard tokens={tokens} cta />
    </div>
  );
}
