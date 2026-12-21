-- ══════════════════════════════════════════════════════════════════════
-- COUPONS — discount codes made by admins in the admin panel
-- (components/admin/Coupons.js) and entered by customers at checkout
-- (components/CouponBox.js → app/api/coupons/check, app/api/payments/*).
-- Applied to the live project on 2026-12-21.
--
--   kind "percent"  value = % off the total (1–100)
--   kind "amount"   value = ₹ off the total
--   kind "free"     the whole page is free: no payment sheet at all, the
--                   link is published the moment the coupon is applied
--
-- Customers can never read this table (so codes cannot be listed or
-- guessed from the browser). They reach a coupon only through the two
-- functions below, which check it on the server.
-- ══════════════════════════════════════════════════════════════════════

create table if not exists public.coupons (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,32}$'),
  kind        text not null check (kind in ('percent', 'amount', 'free')),
  value       numeric not null default 0 check (value >= 0),
  applies_to  text not null default 'all' check (applies_to in ('all', 'invitation', 'greeting')),
  max_uses    int check (max_uses is null or max_uses > 0),      -- null = unlimited
  per_user    int not null default 1 check (per_user > 0),       -- uses per customer
  used_count  int not null default 0,
  expires_at  timestamptz,
  active      boolean not null default true,
  note        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

-- A deleted coupon keeps its history here (coupon_id goes null, the
-- code stays).
create table if not exists public.coupon_redemptions (
  id             uuid primary key default gen_random_uuid(),
  coupon_id      uuid references public.coupons(id) on delete set null,
  code           text not null,
  user_id        uuid not null,
  invitation_id  uuid references public.invitations(id) on delete set null,
  amount_off     numeric not null default 0,
  created_at     timestamptz not null default now(),
  unique (coupon_id, invitation_id)
);

-- Wrong codes typed, so codes cannot be guessed by trying thousands.
create table if not exists public.coupon_attempts (
  id       bigint generated always as identity primary key,
  user_id  uuid not null,
  code     text,
  at       timestamptz not null default now()
);
create index if not exists coupon_attempts_user_at on public.coupon_attempts (user_id, at);
create index if not exists coupon_redemptions_coupon_user on public.coupon_redemptions (coupon_id, user_id);

alter table public.coupons enable row level security;
alter table public.coupon_attempts enable row level security;
alter table public.coupon_redemptions enable row level security;

drop policy if exists coupons_admin_select on public.coupons;
drop policy if exists coupons_admin_insert on public.coupons;
drop policy if exists coupons_admin_update on public.coupons;
drop policy if exists coupons_admin_delete on public.coupons;
create policy coupons_admin_select on public.coupons for select using (public.is_admin());
create policy coupons_admin_insert on public.coupons for insert with check (public.is_admin());
create policy coupons_admin_update on public.coupons for update using (public.is_admin());
create policy coupons_admin_delete on public.coupons for delete using (public.is_admin());

drop policy if exists coupon_redemptions_admin_read on public.coupon_redemptions;
create policy coupon_redemptions_admin_read on public.coupon_redemptions for select using (public.is_admin());

-- Is this code usable by the signed-in customer, for this kind of page?
-- Never raises: `problem` says why not, in words for the customer.
-- p_invitation: the customer's own draft when trying again after a
-- failed publish — a use already recorded on that same page is not
-- held against them. More than 15 wrong codes in an hour and it stops
-- answering for a while.
create or replace function public.coupon_quote(p_code text, p_kind text, p_invitation uuid default null)
returns table (id uuid, code text, kind text, value numeric, problem text)
language plpgsql volatile security definer set search_path = public
as $$
declare c public.coupons; mine int; tries int; here boolean := false;
begin
  if auth.uid() is null then
    return query select null::uuid, null::text, null::text, null::numeric, 'Please sign in again.'::text; return;
  end if;
  select count(*) into tries from public.coupon_attempts a where a.user_id = auth.uid() and a.at > now() - interval '1 hour';
  if tries >= 15 then
    return query select null::uuid, null::text, null::text, null::numeric, 'Too many wrong codes — please try again in an hour.'::text; return;
  end if;
  select * into c from public.coupons where coupons.code = upper(trim(p_code));
  if not found or not c.active then
    insert into public.coupon_attempts (user_id, code) values (auth.uid(), left(upper(trim(p_code)), 40));
    return query select null::uuid, upper(trim(p_code)), null::text, null::numeric, 'That coupon code is not valid.'::text; return;
  end if;
  if p_invitation is not null then
    select exists (select 1 from public.coupon_redemptions r join public.invitations i on i.id = r.invitation_id
                   where r.coupon_id = c.id and r.invitation_id = p_invitation and i.owner_id = auth.uid()) into here;
  end if;
  if here then
    return query select c.id, c.code, c.kind, c.value, null::text; return;
  end if;
  if c.expires_at is not null and c.expires_at < now() then
    return query select c.id, c.code, c.kind, c.value, 'That coupon has expired.'::text; return;
  end if;
  if c.applies_to <> 'all' and c.applies_to <> p_kind then
    return query select c.id, c.code, c.kind, c.value,
      (case when c.applies_to = 'greeting' then 'That coupon is for greeting cards only.' else 'That coupon is for invitations only.' end)::text; return;
  end if;
  if c.max_uses is not null and c.used_count >= c.max_uses then
    return query select c.id, c.code, c.kind, c.value, 'That coupon has been fully used.'::text; return;
  end if;
  select count(*) into mine from public.coupon_redemptions r where r.coupon_id = c.id and r.user_id = auth.uid();
  if mine >= c.per_user then
    return query select c.id, c.code, c.kind, c.value, 'You have already used that coupon.'::text; return;
  end if;
  return query select c.id, c.code, c.kind, c.value, null::text;
end $$;

-- Record a use of the coupon on one of the customer's own pages.
-- p_enforce: re-check the limits under a row lock (a free coupon, used
-- before publishing); false after a payment that already went through.
-- Using it twice on the same page counts once.
create or replace function public.coupon_redeem(p_code text, p_kind text, p_invitation uuid, p_amount_off numeric, p_enforce boolean default true)
returns boolean
language plpgsql volatile security definer set search_path = public
as $$
declare c public.coupons; mine int; n int;
begin
  if not exists (select 1 from public.invitations i where i.id = p_invitation and i.owner_id = auth.uid()) then
    raise exception 'That page is not yours.';
  end if;
  select * into c from public.coupons where coupons.code = upper(trim(p_code)) for update;
  if not found then raise exception 'That coupon code is not valid.'; end if;
  if exists (select 1 from public.coupon_redemptions r where r.coupon_id = c.id and r.invitation_id = p_invitation) then
    return true;
  end if;
  if p_enforce then
    if not c.active then raise exception 'That coupon code is not valid.'; end if;
    if c.expires_at is not null and c.expires_at < now() then raise exception 'That coupon has expired.'; end if;
    if c.applies_to <> 'all' and c.applies_to <> p_kind then raise exception 'That coupon is not for this kind of page.'; end if;
    if c.max_uses is not null and c.used_count >= c.max_uses then raise exception 'That coupon has been fully used.'; end if;
    select count(*) into mine from public.coupon_redemptions r where r.coupon_id = c.id and r.user_id = auth.uid();
    if mine >= c.per_user then raise exception 'You have already used that coupon.'; end if;
  end if;
  insert into public.coupon_redemptions (coupon_id, code, user_id, invitation_id, amount_off)
    values (c.id, c.code, auth.uid(), p_invitation, greatest(coalesce(p_amount_off, 0), 0));
  update public.coupons set used_count = used_count + 1 where coupons.id = c.id;
  return true;
end $$;

revoke all on function public.coupon_quote(text, text, uuid) from public, anon;
revoke all on function public.coupon_redeem(text, text, uuid, numeric, boolean) from public, anon;
grant execute on function public.coupon_quote(text, text, uuid) to authenticated;
grant execute on function public.coupon_redeem(text, text, uuid, numeric, boolean) to authenticated;
