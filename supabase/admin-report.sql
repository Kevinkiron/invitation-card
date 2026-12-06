-- ══════════════════════════════════════════════════════════════════════
-- ADMIN REPORT — what each customer gave, for the admin panel
-- (app/admin/page.js → components/admin/InvitationReport.js).
-- Applied to the live project on 2026-12-06.
--
-- 1. admin_customers(): each customer's sign-in email. Emails live in
--    auth.users, which the browser can never read; this hands them to
--    admins only.
-- 2. admin_uploads(): every photo and song customers uploaded, so the
--    panel can show which ones made it into an invitation and which
--    were uploaded but never used.
-- 3. Chat transcripts: the wizard now saves its conversation with the
--    page (app/api/payments/order). Trying again after closing the
--    payment sheet replaces the earlier transcript, so the owner may
--    delete their own messages.
-- ══════════════════════════════════════════════════════════════════════

create or replace function public.admin_customers()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select u.id, u.email::text, u.created_at, u.last_sign_in_at from auth.users u;
end $$;

create or replace function public.admin_uploads()
returns table (owner_id uuid, bucket text, name text, size bigint, mime text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, storage
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    select (storage.foldername(o.name))[1]::uuid, o.bucket_id::text, o.name::text,
           coalesce((o.metadata->>'size')::bigint, 0), (o.metadata->>'mimetype')::text, o.created_at
    from storage.objects o
    where o.bucket_id in ('invitation-photos', 'invitation-audio')
      and (storage.foldername(o.name))[1] ~ '^[0-9a-f-]{36}$';
end $$;

revoke all on function public.admin_customers() from public, anon;
revoke all on function public.admin_uploads() from public, anon;
grant execute on function public.admin_customers() to authenticated;
grant execute on function public.admin_uploads() to authenticated;

drop policy if exists chat_owner_delete on public.invitation_chat_messages;
create policy chat_owner_delete on public.invitation_chat_messages for delete
  using (exists (select 1 from public.invitations i
                 where i.id = invitation_chat_messages.invitation_id
                   and (i.owner_id = auth.uid() or public.is_admin())));
