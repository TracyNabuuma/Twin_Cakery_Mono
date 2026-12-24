-- Reference media for custom cake requests: up to 2 photos, 1 audio file and 1 video.
alter table public.custom_cake_requests
  add column if not exists reference_photos text[] not null default '{}',
  add column if not exists reference_audio text,
  add column if not exists reference_video text;
