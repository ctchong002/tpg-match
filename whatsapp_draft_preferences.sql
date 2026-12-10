alter table public.profiles
  add column if not exists wa_draft_mode text not null default 'suggested'
    check (wa_draft_mode in ('suggested', 'custom', 'original')),
  add column if not exists wa_draft_template text not null default ''
    check (char_length(wa_draft_template) <= 600);

grant update (wa_draft_mode, wa_draft_template) on public.profiles to authenticated;
