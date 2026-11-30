/*
 * Migration: technician company logo
 *
 * Purpose:
 *   - each independent technician works for their own company, and the report PDF shows that
 *     company's logo in its header. profiles.logo_path points to the logo file.
 *   - the logo is stored in the private company-logos bucket, under {user_id}/.
 *   - technicians upload, view and remove their own logo from Perfil in the app; admins can do the
 *     same for any technician from the panel.
 *
 * Affected objects:
 *   - new column: public.profiles.logo_path
 *   - new check constraint: profiles_logo_path_check
 *   - new storage bucket: company-logos (private) and its policies on storage.objects
 *
 * Notes:
 *   - PNG or WebP up to 512 KB, the same rule as form icons (companyLogoTypes and
 *     companyLogoMaxBytes in packages/shared/src/users.ts).
 *   - the existing policies already let users update their own profile and admins update any, so
 *     logo_path needs no new table policy.
 *   - a new logo is uploaded with a new file name and the old file is removed, so files are never
 *     overwritten, like signatures.
 */

alter table public.profiles add column logo_path text;

alter table public.profiles
  add constraint profiles_logo_path_check check (
    logo_path is null or logo_path like id::text || '/%'
  );

comment on column public.profiles.logo_path is 'Path of the logo of the technician company inside the private company-logos bucket, under {user_id}/.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-logos', 'company-logos', false, 524288, array['image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Technicians can upload their own company logo"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.current_user_role()) = 'technician'
);

create policy "Technicians can view their own company logo"
on storage.objects for select to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.current_user_role()) = 'technician'
);

create policy "Technicians can remove their own company logo"
on storage.objects for delete to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.current_user_role()) = 'technician'
);

create policy "Administrators can upload company logos"
on storage.objects for insert to authenticated
with check (bucket_id = 'company-logos' and (select private.is_admin()));

create policy "Administrators can view company logos"
on storage.objects for select to authenticated
using (bucket_id = 'company-logos' and (select private.is_admin()));

create policy "Administrators can remove company logos"
on storage.objects for delete to authenticated
using (bucket_id = 'company-logos' and (select private.is_admin()));