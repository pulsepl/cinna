-- Cinna · Sprint 1 · Profile photos and covers (Supabase Storage)
-- One private bucket. Each person can write only inside their own folder (<user id>/<file>), and
-- other people can read a file only while it is the current photo or cover of a profile they are
-- allowed to see. Apps fetch photos through short-lived signed URLs, never public links.
-- Skips itself where Supabase Storage isn't installed (the local test stack), so it runs anywhere.

create function public.can_view_profile_media(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id::text = split_part(p_name, '/', 1)
      and (p.avatar_path = p_name or p.cover_path = p_name)
      and (p.id = auth.uid()
           or (p.visibility = 'public' and p.status = 'active' and p.onboarded_at is not null and not public.is_minor(p.id))))
$$;
revoke all on function public.can_view_profile_media(text) from public, anon, authenticated;
grant execute on function public.can_view_profile_media(text) to anon, authenticated;   -- storage policies run as the caller

do $$
begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise notice 'Supabase Storage is not installed here; skipping the profile-media bucket.';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('profile-media', 'profile-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  execute $p$
    create policy "profile media: owners upload into their own folder" on storage.objects for insert to authenticated
    with check (bucket_id = 'profile-media'
                and (storage.foldername(name))[1] = (select auth.uid())::text
                and array_length(storage.foldername(name), 1) = 1)
  $p$;
  execute $p$
    create policy "profile media: owners replace their own files" on storage.objects for update to authenticated
    using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;
  execute $p$
    create policy "profile media: owners delete their own files" on storage.objects for delete to authenticated
    using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;
  execute $p$
    create policy "profile media: visible on profiles people may see" on storage.objects for select to anon, authenticated
    using (bucket_id = 'profile-media'
           and ((storage.foldername(name))[1] = (select auth.uid())::text or public.can_view_profile_media(name)))
  $p$;
end $$;
