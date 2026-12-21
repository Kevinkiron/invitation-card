import { NextResponse } from "next/server";
import { ADDONS, priceOf, planLabel } from "@/lib/pricing";
import { quoteCoupon, redeemCoupon } from "@/lib/coupons";
import { createOrder, razorpayConfigured, razorpayKeyId, userFromRequest } from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* POST {
     kind: "invitation" | "greeting",
     addons: ["music", …],
     invitation: { title, design_config },
     invitationId,          // optional: the unpaid draft from a cancelled try
     events: [{ name, event_date, event_time, venue, address }]   // optional
   } → { orderId, amount, keyId, invitationId }

   Step 1 of 2 (step 2: /api/payments/confirm). The page is SAVED HERE,
   before anyone pays, as status "pending_payment" (not public: the
   public read policy only shows "published"), with a "pending" payment
   row. So once Razorpay takes the money there is always something on
   our side to publish — confirming only flips two statuses, and can be
   retried safely if the first attempt fails.

   The price is worked out here from the add-ons (lib/pricing.js), never
   taken from the browser, and the add-ons saved on the page are these.

   `coupon` (optional): a code made in the admin panel (lib/coupons.js).
   It is checked again here and lowers the price; a coupon that makes
   the page free skips Razorpay altogether — the page is published right
   here and `{ bypassed: true, slug }` comes back, exactly like the dev
   bypass, so the wizard shows the link straight away. */
/* The wizard's conversation, kept with the page for the admin panel
   (components/admin/InvitationReport.js). Replaces any earlier copy, so
   trying again after closing the payment sheet does not double it. Never
   allowed to stop a payment: a transcript is nice to have, the page is
   not. */
async function saveChat(db, invitationId, chat) {
  if (!Array.isArray(chat) || !chat.length) return;
  try {
    await db.from("invitation_chat_messages").delete().eq("invitation_id", invitationId);
    const base = Date.now() - chat.length;
    const rows = chat.slice(-300).map((m, i) => ({
      invitation_id: invitationId,
      role: m?.role === "user" ? "user" : "assistant",
      content: String(m?.content || "").slice(0, 4000),
      created_at: new Date(base + i).toISOString(),
    })).filter((r) => r.content.trim());
    if (rows.length) {
      const { error } = await db.from("invitation_chat_messages").insert(rows);
      if (error) console.warn("[payments/order] chat not saved:", error.message);
    }
  } catch (e) {
    console.warn("[payments/order] chat not saved:", e?.message || e);
  }
}

const isDevBypass = () =>
  process.env.BYPASS_PAYMENT === "true" ||
  process.env.NEXT_PUBLIC_BYPASS_PAYMENT === "true" ||
  (process.env.NODE_ENV === "development" && process.env.BYPASS_PAYMENT !== "false");

export async function POST(req) {
  const { user, db } = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const kind = body.kind === "greeting" ? "greeting" : "invitation";
  const addons = [...new Set((Array.isArray(body.addons) ? body.addons : []).filter((a) => a in ADDONS))];

  let coupon = null;
  if (body.coupon) {
    try {
      /* body.invitationId: the draft from an earlier try, so a free
         coupon already used on it is not refused the second time. */
      coupon = await quoteCoupon(db, body.coupon, kind, addons, String(body.invitationId || "") || null);
    } catch (e) {
      return NextResponse.json({ error: e.message, coupon: true }, { status: e.coupon ? 400 : 502 });
    }
  }
  const amount = (coupon ? coupon.total : priceOf({ addons })) * 100; // paise

  const cfg = body.invitation?.design_config;
  if (!cfg || typeof cfg !== "object") return NextResponse.json({ error: "Nothing to publish." }, { status: 400 });
  const design_config = cfg.tokens ? { ...cfg, tokens: { ...cfg.tokens, addons } } : cfg;

  let draftId = null; // the saved draft, so a retry reuses it (lib/checkout.js)
  try {
    const fields = {
      title: String(body.invitation?.title || "Invitation").slice(0, 200),
      design_config,
    };

    // ── DEV BYPASS: Skip Razorpay and publish directly ──
    if (isDevBypass()) {
      let inv = null;
      const reuse = String(body.invitationId || "");
      if (reuse) {
        const { data: prev } = await db
          .from("invitations").select("id, slug, status, owner_id").eq("id", reuse).maybeSingle();
        if (prev && prev.owner_id === user.id) {
          const { data, error } = await db
            .from("invitations").update({ ...fields, status: "published" }).eq("id", prev.id).select("id, slug").single();
          if (error) throw new Error(`saving the page: ${error.message}`);
          inv = data;
          await db.from("invitation_events").delete().eq("invitation_id", prev.id);
        }
      }
      if (!inv) {
        const { data, error } = await db
          .from("invitations")
          .insert({ owner_id: user.id, ...fields, status: "published", plan: "BASIC" })
          .select("id, slug")
          .single();
        if (error) throw new Error(`saving the page: ${error.message}`);
        inv = data;
      }

      const events = Array.isArray(body.events) ? body.events.slice(0, 20) : [];
      if (events.length) {
        const rows = events.map((e, i) => ({
          invitation_id: inv.id,
          name: String(e?.name || "Celebration").slice(0, 80),
          event_date: e?.event_date || null,
          event_time: e?.event_time || null,
          venue: String(e?.venue || "").slice(0, 160),
          address: String(e?.address || "").slice(0, 160),
          sort_order: i,
        }));
        const { error: e2 } = await db.from("invitation_events").insert(rows);
        if (e2) throw new Error(`saving the events: ${e2.message}`);
      }

      await saveChat(db, inv.id, body.chat);

      await db.from("payments").insert({
        invitation_id: inv.id,
        amount: 0,
        currency: "INR",
        plan: "DEV_BYPASS",
        status: "completed",
        provider: "dev",
        provider_ref: `dev_${Date.now()}`,
      }).catch((err) => console.warn("[payments/order] dev bypass payment row warning:", err));

      return NextResponse.json({
        bypassed: true,
        invitationId: inv.id,
        id: inv.id,
        slug: inv.slug,
        status: "published",
      });
    }

    if (!razorpayConfigured()) {
      return NextResponse.json({ error: "Payments are not set up yet (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)." }, { status: 503 });
    }

    /* Paying again after closing the payment sheet reuses the same
       unpaid draft instead of leaving one behind per attempt. */
    let inv = null;
    const reuse = String(body.invitationId || "");
    if (reuse) {
      const { data: prev } = await db
        .from("invitations").select("id, slug, status, owner_id").eq("id", reuse).maybeSingle();
      if (prev && prev.owner_id === user.id && prev.status === "pending_payment") {
        const { data, error } = await db
          .from("invitations").update(fields).eq("id", prev.id).select("id, slug").single();
        if (error) throw new Error(`saving the page: ${error.message}`);
        inv = data;
        await db.from("invitation_events").delete().eq("invitation_id", prev.id);
      }
    }
    if (!inv) {
      const { data, error } = await db
        .from("invitations")
        .insert({ owner_id: user.id, ...fields, status: "pending_payment", plan: "BASIC" })
        .select("id, slug")
        .single();
      if (error) throw new Error(`saving the page: ${error.message}`);
      inv = data;
    }
    draftId = inv.id;

    const events = Array.isArray(body.events) ? body.events.slice(0, 20) : [];
    if (events.length) {
      const rows = events.map((e, i) => ({
        invitation_id: inv.id,
        name: String(e?.name || "Celebration").slice(0, 80),
        event_date: e?.event_date || null,
        event_time: e?.event_time || null,
        venue: String(e?.venue || "").slice(0, 160),
        address: String(e?.address || "").slice(0, 160),
        sort_order: i,
      }));
      const { error: e2 } = await db.from("invitation_events").insert(rows);
      if (e2) throw new Error(`saving the events: ${e2.message}`);
    }

    await saveChat(db, inv.id, body.chat);

    /* A coupon that makes it free: use it up, publish, done — no payment. */
    if (coupon?.free) {
      try {
        await redeemCoupon(db, { code: coupon.code, kind, invitationId: inv.id, off: coupon.off, enforce: true });
      } catch (e) {
        return NextResponse.json({ error: e.message, coupon: true, invitationId: inv.id }, { status: 400 });
      }
      const { data: pub, error: e3 } = await db
        .from("invitations").update({ status: "published" }).eq("id", inv.id).select("id, slug, status").single();
      if (e3) throw new Error(`publishing the page: ${e3.message}`);
      const { error: e4 } = await db.from("payments").insert({
        invitation_id: inv.id,
        amount: 0,
        currency: "INR",
        plan: `${planLabel({ addons })}+COUPON:${coupon.code}`,
        status: "completed",
        provider: "coupon",
        provider_ref: `coupon_${coupon.code}_${inv.id}`,
      });
      if (e4) console.warn("[payments/order] coupon payment row:", e4.message);
      return NextResponse.json({ bypassed: true, coupon: coupon.code, invitationId: pub.id, id: pub.id, slug: pub.slug, status: pub.status });
    }

    const order = await createOrder(amount, `inv_${inv.id.replace(/-/g, "").slice(0, 24)}`, {
      user_id: user.id,
      invitation_id: inv.id,
      kind,
      addons: addons.join(","),
      ...(coupon ? { coupon: coupon.code, coupon_off: String(coupon.off) } : {}),
    });

    return NextResponse.json({ orderId: order.id, amount: order.amount, keyId: razorpayKeyId(), invitationId: inv.id });
  } catch (e) {
    console.error("[payments/order]", e);
    return NextResponse.json({ error: `Could not start the payment — ${e.message || "unknown error"}.`, invitationId: draftId }, { status: 502 });
  }
}
