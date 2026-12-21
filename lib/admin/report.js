/* ══════════════════════════════════════════════════════════════════════
   ADMIN REPORT — for every invitation and card: what the customer gave
   us, and whether everything they asked (and paid) for is really on the
   page. Pure functions; the panel is components/admin/InvitationReport.js
   and the database side is supabase/admin-report.sql.

   Built after a customer said a photo he uploaded was missing: the
   answer was in the data (two photos from an earlier, unfinished attempt
   were never part of the invite he paid for), but finding it took a
   dozen queries. This puts that on one screen, for every customer.
   ══════════════════════════════════════════════════════════════════════ */

import { SITE_URL } from "@/lib/share";

const PHOTO_BASE = "/storage/v1/object/public/";

const nice = (s) => String(s || "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
const clean = (v) => (v === null || v === undefined ? "" : String(v).trim());
const yes = (v) => clean(v) !== "";

/* What sort of page is this? */
export function kindOf(inv) {
  const cfg = inv.design_config || {};
  const t = cfg.tokens || {};
  if (cfg.kind === "greeting") {
    const name = t.occasionName || nice(t.occasion) || "Greeting";
    return { group: "greeting", label: `${name} card${t.format === "film" ? " (3D film)" : ""}` };
  }
  if (t._cinema || cfg.eventKind === "wedding" || t.eventKind === "wedding") return { group: "wedding", label: "Wedding" };
  const ek = t._premium || t.eventKind || cfg.eventKind;
  if (ek) return { group: "celebration", label: nice(ek) };
  return { group: "legacy", label: `${nice(cfg.eventType) || "Invitation"} (older format)` };
}

export function pageUrl(inv) {
  const greeting = inv.design_config?.kind === "greeting";
  return `${SITE_URL}/${greeting ? "g" : "i"}/${inv.slug}`;
}

/* Every uploaded file a page points at, with where it is used. */
export function usedMedia(inv) {
  const t = inv.design_config?.tokens || {};
  const m = t.media || {};
  const out = [];
  const add = (url, where) => { if (typeof url === "string" && url.includes(PHOTO_BASE)) out.push({ url, where }); };
  add(m.heroImageUrl, "Main photo");
  add(m.heroVideoUrl, "Main video");
  (m.storyImages || []).forEach((u, i) => add(u, `Story ${i + 1}`));
  (m.galleryImages || []).forEach((u, i) => add(u, `Gallery ${i + 1}`));
  add(m.closingImage, "Closing photo");
  add(m.photoUrl, "Photo in the card");
  add(m.musicUrl, m.musicTrackId ? null : "Their own song");
  add(t.cover?.photoUrl, "Card cover");
  const c = t.couple || {};
  add(c.bridePhoto, "Bride photo"); add(c.groomPhoto, "Groom photo"); add(c.couplePhoto, "Couple photo");
  (t.events || []).forEach((e, i) => add(e?.imageUrl, `${e?.name || `Event ${i + 1}`} photo`));
  return out.filter((x) => x.where);
}

export const publicUrl = (supabaseUrl, bucket, name) => `${supabaseUrl}${PHOTO_BASE}${bucket}/${name}`;

/* The customer's answers, as label/value pairs, in the order a person
   would read them. */
export function answers(inv) {
  const cfg = inv.design_config || {};
  const t = cfg.tokens || {};
  const rows = [];
  const put = (label, v) => { if (yes(v)) rows.push([label, clean(v)]); };
  const { group } = kindOf(inv);

  if (group === "greeting") {
    put("Occasion", t.occasionName || nice(t.occasion));
    put("Card type", t.format === "film" ? "In the 3D film" : "Classic card");
    put("To", t.to); put("From", t.from); put("Message", t.message);
    if (t.verse && (t.verse.title || (t.verse.lines || []).length)) put("Their own verse", [t.verse.title, ...(t.verse.lines || [])].filter(Boolean).join("\n"));
    put("Cover", t.cover?.photoUrl ? "Their own photo" : t.cover?.id ? `Our photo (${t.cover.id})` : "");
    put("Paper colour", t.background?.id); put("Text colour", t.style?.ink); put("Font", t.style?.font);
    put("Music", t.media?.musicLabel);
    return rows;
  }

  if (group === "wedding") {
    const c = t.couple || {};
    put("Bride", c.bride); put("Groom", c.groom);
    put("Bride's full name", c.brideFullName); put("Groom's full name", c.groomFullName);
    put("Hosts", c.hosts); put("About the bride", c.brideIntro); put("About the groom", c.groomIntro);
    put("Blessing line", c.blessingLine);
  } else if (group === "celebration") {
    const h = t.host || {};
    put("For", h.name); put("Second name", h.secondName); put("Age", h.age); put("Role", h.role);
    put("About them", h.intro); put("About the second", h.secondIntro); put("Hosts", h.hosts);
  }
  const iv = t.invitation || {};
  put("Religion", iv.religion); put("Line at the top", iv.deityLine || iv.blessingLine);
  put("Date shown", iv.displayDate); put("Countdown to", iv.countdownAt);
  put("Headline", iv.headline); put("Invitation message", iv.message);
  put("Closing message", iv.closingMessage); put("Closing blessing", iv.closingBlessing); put("Thank-you note", iv.thankYouNote);
  const v = t.venue || {};
  put("Venue", [v.name, v.address, v.city, v.state].filter(yes).join(", "));
  put("Map link", v.mapLink); put("Parking", v.parking); put("Directions", v.directions);
  (t.events || []).forEach((e, i) => {
    if (!e) return;
    put(`Event ${i + 1}`, [
      e.name, [e.date, e.time].filter(yes).join(" "), [e.venue, e.address].filter(yes).join(", "),
      e.dressCode && `Dress code: ${e.dressCode}`, e.theme && `Theme: ${e.theme}`, e.description || e.note,
    ].filter(yes).join(" — "));
  });
  (t.story || []).forEach((s, i) => put(`Story ${i + 1}`, [s?.title, s?.description || s?.body].filter(yes).join(": ")));
  const so = t.social || {};
  put("Hashtag", so.hashtag); put("Instagram", so.instagram); put("Live stream", so.liveStream || so.livestream);
  put("Music", t.media?.musicLabel);
  if (group === "legacy") {
    /* older pages: everything written, whatever its shape */
    const walk = (o, path) => {
      if (rows.length > 60 || o === null || o === undefined) return;
      if (typeof o !== "object") { if (yes(o) && !/url$/i.test(path) && !path.startsWith("_")) rows.push([path, clean(o)]); return; }
      Object.entries(o).forEach(([k, val]) => walk(val, path ? `${path}.${k}` : k));
    };
    walk(cfg, "");
  }
  return rows;
}

/* Is everything there? Each check: { ok, label, note? }. `warn` checks
   are things the customer should probably fix; `info` ones are just
   worth knowing. */
/** The coupon code a payment used, if any ("BASE+music+COUPON:DIWALI20"). */
export function couponOf(payment) {
  const m = String(payment?.plan || "").match(/COUPON:([A-Z0-9_-]+)/);
  return m ? m[1] : null;
}

export function checks(inv, { payment, orphans = [] } = {}) {
  const t = inv.design_config?.tokens || {};
  const { group } = kindOf(inv);
  const addons = Array.isArray(t.addons) ? t.addons : [];
  const m = t.media || {};
  const out = [];
  const add = (ok, label, note = "") => out.push({ ok: Boolean(ok), label, note });

  add(inv.status === "published", "Published", inv.status === "published" ? "" : `Status: ${nice(inv.status)} — not visible to guests`);
  add(payment?.status === "completed", "Paid",
    payment ? `${payment.status === "completed" ? "" : `${nice(payment.status)} · `}₹${Number(payment.amount || 0)}${payment.provider === "dev" ? " (test)" : ""}${couponOf(payment) ? ` · coupon ${couponOf(payment)}` : ""}` : "No payment found");

  if (group === "greeting") {
    add(yes(t.to), "Recipient's name"); add(yes(t.from), "Sender's name"); add(yes(t.message), "Message");
  } else if (group === "wedding") {
    add(yes(t.couple?.bride) && yes(t.couple?.groom), "Both names");
    add(yes(t.invitation?.displayDate), "Wedding date");
    add(yes(t.invitation?.message), "Invitation message");
  } else if (group === "celebration") {
    add(yes(t.host?.name), "Who it's for");
    add(yes(t.invitation?.displayDate), "Date");
  }

  if (group === "wedding" || group === "celebration") {
    const evs = (t.events || []).filter(Boolean);
    add(evs.length > 0, "Events", evs.length ? `${evs.length}` : "None");
    evs.forEach((e) => {
      const miss = [!yes(e.date) && "date", !yes(e.time) && "time", !yes(e.venue) && "venue"].filter(Boolean);
      if (miss.length) add(false, `${e.name || "An event"}`, `Missing ${miss.join(", ")}`);
    });
  }

  const photos = usedMedia(inv).filter((x) => !/song|video/i.test(x.where));
  if (addons.includes("photos")) {
    add(photos.length > 0, "Photos add-on used", photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : "Paid for photos but none on the page");
    if (group === "wedding" || group === "celebration") add(yes(m.heroImageUrl), "Main photo", yes(m.heroImageUrl) ? "" : "Shows our default picture");
  }
  if (addons.includes("music")) add(yes(m.musicUrl), "Music add-on used", m.musicLabel || (yes(m.musicUrl) ? "Song chosen" : "Paid for music but no song chosen — the page is silent"));
  if (addons.includes("colour")) add(Boolean(t.background || t.style), "Colours add-on used", t.background?.id || "");
  /* The chat sometimes stores a reply like "Skip" as the answer itself
     (one wedding has the hashtag "#Skip"). */
  const skipped = answers(inv).filter(([, v]) => /^(skip|skipped|no|none|nil|na|n\/a|nothing|-)$/i.test(v.trim()));
  skipped.forEach(([l, v]) => add(false, l, `Saved as “${v}” — probably meant to leave it out`));
  if (orphans.length) add(false, "Uploads not on the page", `${orphans.length} photo${orphans.length > 1 ? "s" : ""} uploaded by this customer that are on none of their pages`);
  return out;
}

export function healthOf(list) {
  const bad = list.filter((c) => !c.ok).length;
  return { bad, total: list.length, label: bad ? `${bad} to check` : "All good" };
}

/* Uploads that are on none of a customer's pages, given to the page
   they were most likely meant for: the first page that customer saved
   after uploading them (or their latest, if none came after). */
export function orphanUploads(invs, uploads) {
  const used = new Set();
  invs.forEach((inv) => usedMedia(inv).forEach((u) => used.add(u.url.split(PHOTO_BASE)[1])));
  const byInv = new Map();
  uploads.forEach((u) => {
    const key = `${u.bucket}/${u.name}`;
    if (used.has(key)) return;
    const mine = invs.filter((i) => i.owner_id === u.owner_id).sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (!mine.length) return;
    const target = mine.find((i) => i.created_at >= u.created_at) || mine[mine.length - 1];
    if (!byInv.has(target.id)) byInv.set(target.id, []);
    byInv.get(target.id).push(u);
  });
  return byInv;
}

/* The Excel workbook: one row per page, every answer, every upload and
   every saved chat message. */
export function workbook(rows, chats, supabaseUrl) {
  const labels = [];
  rows.forEach((r) => r.answers.forEach(([l]) => { if (!labels.includes(l)) labels.push(l); }));
  const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "");

  const pages = [[
    "Created", "Customer", "Email", "Type", "Title", "Link", "Status", "Paid (₹)", "Payment", "Add-ons",
    "Checks", "To fix", ...labels,
  ]];
  rows.forEach((r) => {
    const a = Object.fromEntries(r.answers);
    pages.push([
      fmt(r.inv.created_at), r.customer, r.email, r.kind.label, r.inv.title || "", r.url, nice(r.inv.status),
      r.payment ? Number(r.payment.amount || 0) : "", r.payment ? `${nice(r.payment.status)} ${r.payment.provider_ref || ""}`.trim() : "",
      (r.addons || []).join(", "), r.health.label,
      r.checks.filter((c) => !c.ok).map((c) => `${c.label}${c.note ? `: ${c.note}` : ""}`).join("\n"),
      ...labels.map((l) => a[l] || ""),
    ]);
  });

  const files = [["Customer", "Email", "Page", "Link", "Where it is used", "File", "Uploaded"]];
  rows.forEach((r) => {
    r.media.forEach((m) => files.push([r.customer, r.email, r.inv.title || "", r.url, m.where, m.url, ""]));
    r.orphans.forEach((u) => files.push([r.customer, r.email, r.inv.title || "", r.url, "NOT ON THE PAGE", publicUrl(supabaseUrl, u.bucket, u.name), fmt(u.created_at)]));
  });

  const chat = [["Customer", "Page", "Link", "Time", "Who", "Message"]];
  rows.forEach((r) => (chats.get(r.inv.id) || []).forEach((c) => {
    chat.push([r.customer, r.inv.title || "", r.url, fmt(c.created_at), c.role === "user" ? "Customer" : "Welcvm", c.content]);
  }));

  return [
    { name: "Pages", rows: pages },
    { name: "Photos & files", rows: files },
    { name: "Chat", rows: chat },
  ];
}
