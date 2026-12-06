"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, Search, Check, AlertTriangle, ChevronDown, ChevronRight, MessageSquare, Image as ImageIcon, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Loading, StatusTag } from "@/components/ui";
import { C, money } from "@/lib/theme";
import { kindOf, pageUrl, usedMedia, answers, checks, healthOf, orphanUploads, publicUrl, workbook } from "@/lib/admin/report";
import { downloadXlsx } from "@/lib/admin/xlsx";

/* ══════════════════════════════════════════════════════════════════════
   ADMIN · INVITATIONS — every page a customer made: what they told us,
   the photos they uploaded (and any that never made it onto the page),
   their chat with the wizard, and a checklist of whether everything
   they paid for is really there. "Download Excel" exports the same, for
   the rows on screen. The rules live in lib/admin/report.js; emails and
   uploads come from two admin-only database functions
   (supabase/admin-report.sql).
   ══════════════════════════════════════════════════════════════════════ */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

const FILTERS = [
  ["all", "All pages"],
  ["attention", "Needs attention"],
  ["live", "Paid & live"],
  ["unpaid", "Not paid"],
  ["wedding", "Weddings"],
  ["celebration", "Other events"],
  ["greeting", "Greeting cards"],
];

const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");

/* `fixture` — the raw query results, for checking the panel without a
   database; normally the panel reads them itself. */
export default function InvitationReport({ fixture = null }) {
  const [data, setData] = useState(null);
  const [warn, setWarn] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [inv, pay, prof, chat, mails, ups] = fixture || await Promise.all([
        supabase.from("invitations").select("id,slug,title,status,owner_id,created_at,updated_at,design_config").order("created_at", { ascending: false }),
        supabase.from("payments").select("*").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id,full_name"),
        supabase.from("invitation_chat_messages").select("invitation_id,role,content,created_at").order("created_at", { ascending: true }),
        supabase.rpc("admin_customers"),
        supabase.rpc("admin_uploads"),
      ]);
      if (mails.error || ups.error) setWarn("Emails and unused uploads need the admin database functions — run supabase/admin-report.sql once in Supabase.");
      const invs = inv.data || [];
      const names = new Map((prof.data || []).map((p) => [p.id, p.full_name]));
      const emails = new Map((mails.data || []).map((u) => [u.id, u.email]));
      const pays = new Map();
      (pay.data || []).forEach((p) => {
        const prev = pays.get(p.invitation_id);
        if (!prev || (prev.status !== "completed" && p.status === "completed")) pays.set(p.invitation_id, p);
      });
      const chats = new Map();
      (chat.data || []).forEach((c) => { if (!chats.has(c.invitation_id)) chats.set(c.invitation_id, []); chats.get(c.invitation_id).push(c); });
      const orphans = orphanUploads(invs, (ups.data || []).filter((u) => u.bucket === "invitation-photos"));

      const rows = invs.map((i) => {
        const payment = pays.get(i.id) || null;
        const lost = orphans.get(i.id) || [];
        const list = checks(i, { payment, orphans: lost });
        return {
          inv: i,
          kind: kindOf(i),
          url: pageUrl(i),
          customer: (names.get(i.owner_id) || "").trim() || `${i.owner_id.slice(0, 8)}…`,
          email: emails.get(i.owner_id) || "",
          payment,
          addons: i.design_config?.tokens?.addons || [],
          answers: answers(i),
          media: usedMedia(i),
          orphans: lost,
          checks: list,
          health: healthOf(list),
        };
      });
      setData({ rows, chats });
    })();
  }, []);

  const shown = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (filter === "attention" && !r.health.bad) return false;
      if (filter === "live" && !(r.inv.status === "published" && r.payment?.status === "completed")) return false;
      if (filter === "unpaid" && r.payment?.status === "completed") return false;
      if (["wedding", "celebration", "greeting"].includes(filter) && r.kind.group !== filter) return false;
      if (!s) return true;
      return [r.customer, r.email, r.inv.title, r.inv.slug, r.kind.label, ...r.answers.map((a) => a[1])].join(" ").toLowerCase().includes(s);
    });
  }, [data, q, filter]);

  if (!data) return <Loading label="Reading every page…" />;

  function exportExcel() {
    setBusy(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      downloadXlsx(workbook(shown, data.chats, SUPABASE_URL), `welcvm-pages-${stamp}.xlsx`);
    } finally {
      setTimeout(() => setBusy(false), 400);
    }
  }

  const needs = data.rows.filter((r) => r.health.bad).length;

  return (
    <div>
      {warn && (
        <div style={{ fontSize: 13, color: "#8a5a12", background: "#fdf3e3", border: "1px solid #f1d9ad", borderRadius: 10, padding: "10px 14px", marginBottom: 14 }}>{warn}</div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <label style={{ flex: "1 1 260px", display: "flex", alignItems: "center", gap: 8, border: `1px solid ${C.line}`, borderRadius: 12, padding: "0 12px", background: "#fff" }}>
          <Search size={15} color={C.muted} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name, email, title or answer…"
            style={{ border: 0, outline: 0, padding: "11px 0", width: "100%", fontSize: 14, background: "transparent" }} />
        </label>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}
          style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: "11px 12px", fontSize: 14, background: "#fff", fontWeight: 600 }}>
          {FILTERS.map(([k, l]) => <option key={k} value={k}>{l}{k === "attention" ? ` (${needs})` : ""}</option>)}
        </select>
        <button type="button" className="btn btn-primary" onClick={exportExcel} disabled={busy || !shown.length}>
          {busy ? <Loader2 size={15} className="spin" /> : <Download size={15} />} Download Excel
        </button>
      </div>
      <p style={{ fontSize: 12.5, color: C.muted, margin: "0 0 12px" }}>
        {shown.length} of {data.rows.length} pages · the Excel file holds the pages shown, with every answer, photo and chat message.
      </p>

      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="dt" style={{ minWidth: 760 }}>
          <thead>
            <tr><th style={{ width: 28 }} /><th>Created</th><th>Customer</th><th>Page</th><th>Paid</th><th>Checks</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const isOpen = open === r.inv.id;
              return (
                <Fragment key={r.inv.id}>
                  <tr onClick={() => setOpen(isOpen ? null : r.inv.id)} style={{ cursor: "pointer", background: isOpen ? "#fbf6ef" : undefined }}>
                    <td style={{ paddingRight: 0 }}>{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} color={C.muted} />}</td>
                    <td style={{ color: C.muted, whiteSpace: "nowrap", fontSize: 13 }}>{when(r.inv.created_at)}</td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{r.customer}</div>
                      <div style={{ fontSize: 12, color: C.muted }}>{r.email}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.inv.title || "Untitled"}</div>
                      <div style={{ fontSize: 12, color: C.muted, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        {r.kind.label} <StatusTag status={r.inv.status} />
                      </div>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {r.payment ? (
                        <span style={{ fontWeight: 700, color: r.payment.status === "completed" ? C.green : C.muted }}>
                          {money(r.payment.amount || 0)}{r.payment.provider === "dev" ? " (test)" : ""}
                        </span>
                      ) : <span style={{ color: C.muted }}>—</span>}
                      {r.addons.length > 0 && <div style={{ fontSize: 11.5, color: C.muted }}>+ {r.addons.join(", ")}</div>}
                    </td>
                    <td>
                      <span className="tag" style={r.health.bad
                        ? { color: "#9A6B12", background: "rgba(232,145,45,.16)" }
                        : { color: C.green, background: "rgba(63,125,83,.12)" }}>
                        {r.health.bad ? <AlertTriangle size={12} /> : <Check size={12} />} {r.health.label}
                      </span>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={6} style={{ background: "#fbf6ef", padding: "6px 18px 22px" }}>
                        <Detail row={r} chat={data.chats.get(r.inv.id) || []} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!shown.length && <tr><td colSpan={6} style={{ color: C.muted }}>Nothing matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const h3 = { fontSize: 11.5, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: C.muted, margin: "16px 0 8px", display: "flex", alignItems: "center", gap: 6 };

function Detail({ row, chat }) {
  const { inv, url, answers: ans, checks: list, media, orphans, payment } = row;
  return (
    <div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", fontSize: 13, marginTop: 8 }}>
        <a href={url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" style={{ textDecoration: "none" }}>
          <ExternalLink size={13} /> Open the page
        </a>
        <span style={{ color: C.muted }}>/{inv.slug} · last saved {when(inv.updated_at)}</span>
        {payment?.provider_ref && <span style={{ color: C.muted }}>· {payment.provider} {payment.provider_ref}</span>}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 22 }} className="adm-detail">
        <div>
          <p style={h3}>What they gave us</p>
          {ans.length ? (
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "150px 1fr", gap: "6px 14px", fontSize: 13.5 }}>
              {ans.map(([l, v], i) => (
                <Fragment key={i}>
                  <dt style={{ color: C.muted, fontWeight: 600 }}>{l}</dt>
                  <dd style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{v}</dd>
                </Fragment>
              ))}
            </dl>
          ) : <p style={{ fontSize: 13, color: C.muted }}>Nothing recorded.</p>}
        </div>

        <div>
          <p style={h3}>Checks</p>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6, fontSize: 13.5 }}>
            {list.map((c, i) => (
              <li key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                {c.ok ? <Check size={15} color={C.green} style={{ flexShrink: 0, marginTop: 2 }} /> : <AlertTriangle size={15} color="#c27c12" style={{ flexShrink: 0, marginTop: 2 }} />}
                <span><b style={{ fontWeight: 700 }}>{c.label}</b>{c.note ? <span style={{ color: C.muted }}> — {c.note}</span> : null}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p style={h3}><ImageIcon size={13} /> Photos on the page ({media.length})</p>
      <Thumbs items={media.map((m) => ({ url: m.url, label: m.where }))} empty="No uploaded photos on this page." />

      {orphans.length > 0 && (
        <>
          <p style={{ ...h3, color: "#c27c12" }}><AlertTriangle size={13} /> Uploaded but not on any of their pages ({orphans.length})</p>
          <Thumbs items={orphans.map((u) => ({ url: publicUrl(SUPABASE_URL, u.bucket, u.name), label: `Uploaded ${when(u.created_at)}` }))} />
        </>
      )}

      <p style={h3}><MessageSquare size={13} /> Their chat with the wizard</p>
      {chat.length ? (
        <div style={{ display: "grid", gap: 6, maxHeight: 420, overflowY: "auto", padding: "4px 2px" }}>
          {chat.map((c, i) => (
            <div key={i} style={{
              justifySelf: c.role === "user" ? "end" : "start", maxWidth: "80%", whiteSpace: "pre-wrap", fontSize: 13,
              background: c.role === "user" ? C.heart : "#fff", color: c.role === "user" ? "#fff" : C.ink,
              border: c.role === "user" ? 0 : `1px solid ${C.line}`, borderRadius: 14, padding: "8px 12px",
            }}>{c.content}</div>
          ))}
        </div>
      ) : (
        <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>
          Not saved for this page — chats are saved for pages published from now on. Their answers above are what the chat produced.
        </p>
      )}
    </div>
  );
}

function Thumbs({ items, empty }) {
  if (!items.length) return <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>{empty}</p>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: 10 }}>
      {items.map((it, i) => (
        <a key={i} href={it.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: C.ink }}>
          <span style={{ display: "block", aspectRatio: "4 / 5", borderRadius: 10, overflow: "hidden", background: "#eee3d6", border: `1px solid ${C.line}` }}>
            <img src={it.url} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </span>
          <span style={{ display: "block", fontSize: 11.5, marginTop: 4, color: C.muted, lineHeight: 1.3 }}>{it.label}</span>
        </a>
      ))}
    </div>
  );
}
