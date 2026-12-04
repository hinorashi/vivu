alter table vivu.profiles
  add column if not exists label_preferences jsonb
    not null
    default '{"places":false,"feedback":true,"visitors":true}'::jsonb;

alter table vivu.profiles
  drop constraint if exists profiles_label_preferences_shape;

alter table vivu.profiles
  add constraint profiles_label_preferences_shape
  check (
    jsonb_typeof(label_preferences) = 'object'
    and jsonb_typeof(label_preferences -> 'places') = 'boolean'
    and jsonb_typeof(label_preferences -> 'feedback') = 'boolean'
    and jsonb_typeof(label_preferences -> 'visitors') = 'boolean'
    and (label_preferences - array['places', 'feedback', 'visitors']) = '{}'::jsonb
  );