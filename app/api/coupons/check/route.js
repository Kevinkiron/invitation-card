import { NextResponse } from "next/server";
import { ADDONS } from "@/lib/pricing";
import { userFromRequest } from "@/lib/razorpay";
import { quoteCoupon } from "@/lib/coupons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* POST { code, kind: "invitation" | "greeting", addons: [...] }
   → { ok: true, code, kind, value, label, base, off, total, free }
   | { ok: false, error }

   Only shows the customer what the coupon does to their total; the
   price that is actually charged is worked out again in
   /api/payments/order. */
export async function POST(req) {
  const { user, db } = await userFromRequest(req);
  if (!user) return NextResponse.json({ ok: false, error: "Please sign in again." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const kind = body.kind === "greeting" ? "greeting" : "invitation";
  const addons = [...new Set((Array.isArray(body.addons) ? body.addons : []).filter((a) => a in ADDONS))];
  try {
    const q = await quoteCoupon(db, body.code, kind, addons);
    if (!q) return NextResponse.json({ ok: false, error: "Type a coupon code first." }, { status: 400 });
    return NextResponse.json({ ok: true, ...q });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message }, { status: e.coupon ? 400 : 502 });
  }
}
