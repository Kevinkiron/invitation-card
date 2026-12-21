"use client";

import { useEffect, useRef, useState } from "react";
import { Ticket, Loader2, X as XIcon, Check } from "lucide-react";
import { C, money } from "@/lib/theme";

/* ══════════════════════════════════════════════════════════════════════
   COUPON BOX — "Have a coupon code?" above Pay on /create and
   /greetings/create. Codes are made by admins (components/admin/
   Coupons.js) and checked on the server (app/api/coupons/check); the
   result is shown in the PriceSummary bill. A coupon that makes the
   page free turns the Pay button into "Create my link" — the link is
   published without any payment (app/api/payments/order).

   `coupon` is the server's answer: { code, label, off, total, free }.
   It is checked again whenever the add-ons (and so the total) change.
   ══════════════════════════════════════════════════════════════════════ */

async function check(session, code, kind, addons) {
  const res = await fetch("/api/coupons/check", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
    body: JSON.stringify({ code, kind, addons }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || "That coupon could not be checked.");
  return data;
}

export default function CouponBox({ session, kind, addons = [], coupon, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const addonKey = [...addons].sort().join(",");
  const first = useRef(true);

  async function apply(c = code) {
    const clean = String(c || "").trim().toUpperCase();
    if (!clean) { setErr("Type a coupon code first."); return; }
    setBusy(true); setErr("");
    try {
      onChange(await check(session, clean, kind, addons));
      setOpen(false);
    } catch (e) {
      setErr(e.message);
      setCode(clean);
      setOpen(true); // show why, even when this was a re-check of an applied coupon
      onChange(null);
    } finally {
      setBusy(false);
    }
  }

  /* The total changed (an add-on unlocked) — ask again for the new price. */
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (coupon?.code) apply(coupon.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addonKey]);

  if (coupon) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 9, background: "#eef8ef", border: "1px solid #c8e6c9", borderRadius: 12, padding: "9px 11px", margin: "8px 0 4px" }}>
        <Ticket size={15} color={C.green} />
        <span style={{ flex: 1, fontSize: 12.5, color: "#1b5e20", lineHeight: 1.4 }}>
          <strong style={{ letterSpacing: ".04em" }}>{coupon.code}</strong> applied — {coupon.free ? "your link is free" : `${coupon.label}, you save ${money(coupon.off)}`}
        </span>
        <button type="button" onClick={() => { onChange(null); setCode(""); }} disabled={disabled} aria-label="Remove coupon"
          style={{ border: 0, background: "none", color: "#2e7d32", cursor: "pointer", display: "flex", alignItems: "center", gap: 3, fontSize: 12, fontWeight: 700, fontFamily: "inherit" }}>
          <XIcon size={13} /> Remove
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} disabled={disabled}
        style={{ display: "inline-flex", alignItems: "center", gap: 6, border: 0, background: "none", padding: "6px 0", margin: "4px 0", color: C.heart, fontSize: 12.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
        <Ticket size={14} /> Have a coupon code?
      </button>
    );
  }

  return (
    <div style={{ margin: "8px 0 4px" }}>
      <div style={{ display: "flex", gap: 7 }}>
        <input
          autoFocus value={code} placeholder="Enter coupon code" aria-label="Coupon code" maxLength={32}
          onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "")); setErr(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }}
          style={{ flex: 1, minWidth: 0, border: `1px solid ${err ? "#e0a49a" : C.line}`, borderRadius: 10, padding: "9px 11px", fontSize: 14, fontWeight: 700, letterSpacing: ".06em", fontFamily: "inherit", background: "#fff", color: C.ink }}
        />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => apply()} disabled={busy || disabled} style={{ flexShrink: 0 }}>
          {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />} Apply
        </button>
        <button type="button" onClick={() => { setOpen(false); setErr(""); }} aria-label="Close"
          style={{ border: 0, background: "none", color: C.muted, cursor: "pointer", padding: "0 2px" }}><XIcon size={15} /></button>
      </div>
      {err && <div role="alert" style={{ fontSize: 12, color: "#9b2c1f", marginTop: 6 }}>{err}</div>}
    </div>
  );
}
