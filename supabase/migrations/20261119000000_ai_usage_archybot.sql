-- archyphoto photos (plate) and Archy placed in a photo (archybot) have their own daily limits.
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('generate', 'cutout', 'outpaint', 'explore', 'plate', 'archybot'));
