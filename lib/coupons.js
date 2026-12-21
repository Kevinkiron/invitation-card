import { priceOf, applyCoupon, couponLabel } from "@/lib/pricing";

/* ══════════════════════════════════════════════════════════════════════
   COUPONS — server side (app/api/coupons/check, app/api/payments/*).
   The checks live in the database (supabase/coupons.sql:
   coupon_quote / coupon_redeem) so the browser can never read the
   coupons table; this only asks them and works out the price.
   ══════════════════════════════════════════════════════════════════════ */

export const cleanCode = (code) => String(code || "").trim().toUpperCase().slice(0, 32);

/** The price with this coupon, or throws (err.coupon = the customer's fault). */
export async function quoteCoupon(db, code, kind, addons, invitationId = null) {
  const c = cleanCode(code);
  if (!c) return null;
  const { data, error } = await db.rpc("coupon_quote", { p_code: c, p_kind: kind, p_invitation: invitationId || null });
  if (error) {
    const missing = /coupon_quote|schema cache|does not exist/i.test(error.message);
    throw new Error(missing ? "Coupons are not available right now." : error.message);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.problem) {
    const e = new Error(row?.problem || "That coupon code is not valid.");
    e.coupon = true;
    throw e;
  }
  const base = priceOf({ addons });
  const r = applyCoupon(base, row);
  return {
    code: row.code, kind: row.kind, value: Number(row.value), label: couponLabel(row),
    base, off: r.off, total: r.total, free: r.free,
  };
}

/** Count one use of the coupon on this page (once per page). */
export async function redeemCoupon(db, { code, kind, invitationId, off, enforce }) {
  const { error } = await db.rpc("coupon_redeem", {
    p_code: cleanCode(code), p_kind: kind, p_invitation: invitationId, p_amount_off: off || 0, p_enforce: Boolean(enforce),
  });
  if (error) {
    const e = new Error(error.message.replace(/^.*?:\s*/, "") || "That coupon could not be used.");
    e.coupon = true;
    throw e;
  }
}
