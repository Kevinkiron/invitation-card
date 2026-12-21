"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Loader2, Ticket, Copy, Check, Trash2, Shuffle, Pause, Play, Pencil, X as XIcon } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Loading } from "@/components/ui";
import { C, money } from "@/lib/theme";
import { couponLabel } from "@/lib/pricing";

/* ══════════════════════════════════════════════════════════════════════
   COUPONS — the admin panel's "Coupons" tab (app/admin/page.js).

   Admins make codes here; customers type them above Pay
   (components/CouponBox.js). Three kinds:
     % off      a percentage off the whole bill (page + add-ons)
     ₹ off      a fixed amount off
     Free       no payment at all — the link is published the moment the
                customer applies it and taps "Create my link"
   Each code can be limited to invitations or greeting cards, to a total
   number of uses, to a number of uses per customer, and to a last date.
   Pausing a code stops it working straight away; uses so far are kept.
   A code's amount and limits can be changed later (Edit); its name and
   kind cannot — make a new code instead. Deleting one keeps its past
   uses in "Recent coupon uses".

   Tables and checks: supabase/coupons.sql (only admins can read them).
   ══════════════════════════════════════════════════════════════════════ */

const EMPTY = { code: "", kind: "percent", value: "10", applies_to: "all", max_uses: "", per_user: "1", expires: "", note: "" };
const FOR = { all: "Invitations & greeting cards", invitation: "Invitations only", greeting: "Greeting cards only" };

function randomCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "WELC";
  for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}

const dateText = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function Coupons() {
  const [items, setItems] = useState(null);
  const [uses, setUses] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [copied, setCopied] = useState(null);
  const [edit, setEdit] = useState(null); // { id, value, applies_to, max_uses, per_user, expires, note }
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const load = useCallback(async () => {
    const [c, r] = await Promise.all([
      supabase.from("coupons").select("*").order("created_at", { ascending: false }),
      supabase.from("coupon_redemptions").select("id, coupon_id, code, amount_off, created_at, invitation:invitations(title, slug, design_config)").order("created_at", { ascending: false }).limit(30),
    ]);
    if (c.error) {
      setErr(/relation|does not exist|schema cache/i.test(c.error.message)
        ? "Coupons are not set up in the database yet — run supabase/coupons.sql in the Supabase SQL editor."
        : c.error.message);
      setItems([]);
      return;
    }
    setItems(c.data || []);
    setUses(r.data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    setErr(""); setOk("");
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) { setErr("The code needs 3–32 letters or numbers (dashes and underscores are fine)."); return; }
    const value = f.kind === "free" ? 0 : Number(f.value);
    if (f.kind !== "free" && !(value > 0)) { setErr("Enter how much the coupon takes off."); return; }
    if (f.kind === "percent" && value > 100) { setErr("A percentage can be at most 100 — or choose “Free”."); return; }
    setBusy(true);
    const { error } = await supabase.from("coupons").insert({
      code,
      kind: f.kind,
      value,
      applies_to: f.applies_to,
      max_uses: f.max_uses ? Math.max(1, parseInt(f.max_uses, 10)) : null,
      per_user: Math.max(1, parseInt(f.per_user, 10) || 1),
      expires_at: f.expires ? new Date(`${f.expires}T23:59:59+05:30`).toISOString() : null,
      note: f.note.trim() || null,
    });
    setBusy(false);
    if (error) {
      setErr(/duplicate|unique/i.test(error.message) ? `There is already a coupon called ${code}.` : error.message);
      return;
    }
    setOk(`Coupon ${code} created — ${couponLabel({ kind: f.kind, value })}.`);
    setF({ ...EMPTY });
    load();
  }

  function startEdit(c) {
    setErr(""); setOk("");
    setEdit({
      id: c.id, kind: c.kind, value: String(c.value ?? ""), applies_to: c.applies_to,
      max_uses: c.max_uses ? String(c.max_uses) : "", per_user: String(c.per_user || 1),
      expires: c.expires_at ? new Date(new Date(c.expires_at).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10) : "",
      note: c.note || "",
    });
  }
  async function saveEdit(c) {
    const value = edit.kind === "free" ? 0 : Number(edit.value);
    if (edit.kind !== "free" && !(value > 0)) { setErr("Enter how much the coupon takes off."); return; }
    if (edit.kind === "percent" && value > 100) { setErr("A percentage can be at most 100."); return; }
    const maxUses = edit.max_uses ? Math.max(1, parseInt(edit.max_uses, 10)) : null;
    if (maxUses && maxUses < c.used_count) { setErr(`It has already been used ${c.used_count} times — the limit cannot be lower than that.`); return; }
    setSaving(true);
    const { error } = await supabase.from("coupons").update({
      value, applies_to: edit.applies_to, max_uses: maxUses,
      per_user: Math.max(1, parseInt(edit.per_user, 10) || 1),
      expires_at: edit.expires ? new Date(`${edit.expires}T23:59:59+05:30`).toISOString() : null,
      note: edit.note.trim() || null,
    }).eq("id", c.id);
    setSaving(false);
    if (error) { setErr(error.message); return; }
    setOk(`Coupon ${c.code} updated.`);
    setEdit(null);
    load();
  }
  const setE = (k) => (e) => setEdit((x) => ({ ...x, [k]: e.target.value }));

  async function toggle(c) {
    await supabase.from("coupons").update({ active: !c.active }).eq("id", c.id);
    load();
  }
  async function remove(c) {
    if (!window.confirm(`Delete the coupon ${c.code}? Customers will no longer be able to use it. Its past uses stay in the list below. This cannot be undone.`)) return;
    const { error } = await supabase.from("coupons").delete().eq("id", c.id);
    if (error) setErr(error.message);
    load();
  }
  function copy(code) {
    navigator.clipboard?.writeText(code).then(() => { setCopied(code); setTimeout(() => setCopied(null), 1500); }).catch(() => {});
  }

  const status = (c) => {
    if (!c.active) return ["Paused", "#8c7b70", "#f1ece6"];
    if (c.expires_at && new Date(c.expires_at) < new Date()) return ["Expired", "#9b2c1f", "#fdecea"];
    if (c.max_uses && c.used_count >= c.max_uses) return ["Used up", "#9b2c1f", "#fdecea"];
    return ["Active", "#1b5e20", "#e8f5e9"];
  };
  const byId = Object.fromEntries((items || []).map((c) => [c.id, c]));

  return (
    <>
      <form className="card" onSubmit={create} style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 16 }}>
          <Ticket size={18} color={C.maroon} />
          <strong style={{ fontSize: 16 }}>Create a coupon</strong>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "0 16px" }}>
          <div className="field">
            <label>Coupon code</label>
            <div style={{ display: "flex", gap: 6 }}>
              <input value={f.code} onChange={(e) => setF((x) => ({ ...x, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") }))} placeholder="DIWALI20" maxLength={32} style={{ letterSpacing: ".05em", fontWeight: 700 }} />
              <button type="button" className="btn btn-ghost btn-sm" title="Make a random code" onClick={() => setF((x) => ({ ...x, code: randomCode() }))}><Shuffle size={14} /></button>
            </div>
          </div>
          <div className="field">
            <label>Discount</label>
            <select value={f.kind} onChange={set("kind")}>
              <option value="percent">% off</option>
              <option value="amount">₹ off</option>
              <option value="free">Free — publish with no payment</option>
            </select>
          </div>
          {f.kind !== "free" && (
            <div className="field">
              <label>{f.kind === "percent" ? "Percent off" : "Rupees off"}</label>
              <input type="number" min="1" max={f.kind === "percent" ? 100 : undefined} value={f.value} onChange={set("value")} placeholder={f.kind === "percent" ? "20" : "50"} />
            </div>
          )}
          <div className="field">
            <label>Works on</label>
            <select value={f.applies_to} onChange={set("applies_to")}>
              {Object.entries(FOR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Total uses (empty = unlimited)</label>
            <input type="number" min="1" value={f.max_uses} onChange={set("max_uses")} placeholder="Unlimited" />
          </div>
          <div className="field">
            <label>Uses per customer</label>
            <input type="number" min="1" value={f.per_user} onChange={set("per_user")} />
          </div>
          <div className="field">
            <label>Last day (optional)</label>
            <input type="date" value={f.expires} onChange={set("expires")} />
          </div>
          <div className="field">
            <label>Note for admins (optional)</label>
            <input value={f.note} onChange={set("note")} placeholder="For the Instagram giveaway" />
          </div>
        </div>
        {err && <div role="alert" style={{ fontSize: 13, color: "#9b2c1f", background: "#fdecea", border: "1px solid #f5c2bb", borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{err}</div>}
        {ok && <div style={{ fontSize: 13, color: "#1b5e20", background: "#e8f5e9", border: "1px solid #c8e6c9", borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>{ok}</div>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} Create coupon
        </button>
      </form>

      {!items && <Loading />}
      {items && !items.length && !err && <div style={{ color: C.muted, fontSize: 14, padding: "10px 4px" }}>No coupons yet.</div>}
      {items?.map((c) => {
        const [label, fg, bg] = status(c);
        return (
          <div key={c.id} className="card" style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 11, padding: "16px 20px", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 16, letterSpacing: ".05em" }}>{c.code}</strong>
                <button type="button" onClick={() => copy(c.code)} title="Copy code" style={{ border: 0, background: "none", cursor: "pointer", color: C.muted, padding: 2 }}>
                  {copied === c.code ? <Check size={13} color={C.green} /> : <Copy size={13} />}
                </button>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: c.kind === "free" ? "#fff" : C.maroon, background: c.kind === "free" ? C.green : `${C.maroon}14`, borderRadius: 999, padding: "3px 10px" }}>{couponLabel(c)}</span>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "3px 10px" }}>{label}</span>
              </div>
              <div style={{ fontSize: 12.5, color: C.muted, marginTop: 5, lineHeight: 1.5 }}>
                {FOR[c.applies_to]} · used {c.used_count}{c.max_uses ? ` of ${c.max_uses}` : ""} · {c.per_user} per customer
                {c.expires_at ? ` · until ${dateText(c.expires_at)}` : ""}
                {c.note ? <><br />{c.note}</> : null}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn btn-ghost btn-sm" onClick={() => (edit?.id === c.id ? setEdit(null) : startEdit(c))}>
                {edit?.id === c.id ? <><XIcon size={13} /> Close</> : <><Pencil size={13} /> Edit</>}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => toggle(c)}>
                {c.active ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Resume</>}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(c)} style={{ color: "#9b2c1f" }}>
                <Trash2 size={13} /> Delete
              </button>
            </div>
            {edit?.id === c.id && (
              <div style={{ flexBasis: "100%", borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0 14px" }}>
                  {edit.kind !== "free" && (
                    <div className="field">
                      <label>{edit.kind === "percent" ? "Percent off" : "Rupees off"}</label>
                      <input type="number" min="1" value={edit.value} onChange={setE("value")} />
                    </div>
                  )}
                  <div className="field">
                    <label>Works on</label>
                    <select value={edit.applies_to} onChange={setE("applies_to")}>
                      {Object.entries(FOR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Total uses (empty = unlimited)</label>
                    <input type="number" min="1" value={edit.max_uses} onChange={setE("max_uses")} placeholder="Unlimited" />
                  </div>
                  <div className="field">
                    <label>Uses per customer</label>
                    <input type="number" min="1" value={edit.per_user} onChange={setE("per_user")} />
                  </div>
                  <div className="field">
                    <label>Last day (optional)</label>
                    <input type="date" value={edit.expires} onChange={setE("expires")} />
                  </div>
                  <div className="field">
                    <label>Note for admins</label>
                    <input value={edit.note} onChange={setE("note")} />
                  </div>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => saveEdit(c)} disabled={saving}>
                  {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />} Save changes
                </button>
              </div>
            )}
          </div>
        );
      })}

      {uses.length > 0 && (
        <div className="card" style={{ marginTop: 24, overflowX: "auto" }}>
          <strong style={{ fontSize: 15, display: "block", marginBottom: 10 }}>Recent coupon uses</strong>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: C.muted, fontSize: 11.5 }}>
                <th style={{ padding: "6px 8px" }}>When</th><th style={{ padding: "6px 8px" }}>Coupon</th><th style={{ padding: "6px 8px" }}>Page</th><th style={{ padding: "6px 8px" }}>Discount</th>
              </tr>
            </thead>
            <tbody>
              {uses.map((u) => {
                const kind = u.invitation?.design_config?.kind === "greeting" ? "g" : "i";
                return (
                  <tr key={u.id} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td style={{ padding: "8px" }}>{dateText(u.created_at)}</td>
                    <td style={{ padding: "8px", fontWeight: 700 }}>{u.code || byId[u.coupon_id]?.code || "—"}</td>
                    <td style={{ padding: "8px" }}>
                      {u.invitation?.slug
                        ? <a href={`/${kind}/${u.invitation.slug}`} target="_blank" rel="noreferrer" style={{ color: C.heart }}>{u.invitation.title || u.invitation.slug}</a>
                        : "Deleted page"}
                    </td>
                    <td style={{ padding: "8px" }}>{money(Number(u.amount_off) || 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
