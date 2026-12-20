alter table public.photos add column if not exists social text check (char_length(social) <= 60);
alter table public.photos add column if not exists caption text check (char_length(caption) <= 140);
