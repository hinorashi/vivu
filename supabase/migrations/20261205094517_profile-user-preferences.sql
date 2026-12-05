alter table vivu.profiles
  add column if not exists user_preferences jsonb
    not null
    default '{"layer":"satellite","autoRotate":true,"music":true,"sceneMotion":true,"labels":{"places":false,"feedback":true,"visitors":true}}'::jsonb;

update vivu.profiles
set user_preferences = jsonb_set(
  user_preferences,
  '{labels}',
  jsonb_build_object(
    'places', coalesce(label_preferences -> 'places', 'false'::jsonb),
    'feedback', coalesce(label_preferences -> 'feedback', 'true'::jsonb),
    'visitors', coalesce(label_preferences -> 'visitors', 'true'::jsonb)
  ),
  true
);

alter table vivu.profiles
  drop constraint if exists profiles_user_preferences_shape;

alter table vivu.profiles
  add constraint profiles_user_preferences_shape
  check (
    jsonb_typeof(user_preferences) = 'object'
    and user_preferences ?& array[
      'layer', 'autoRotate', 'music', 'sceneMotion', 'labels'
    ]
    and (user_preferences ->> 'layer') in ('satellite', 'plan')
    and jsonb_typeof(user_preferences -> 'autoRotate') = 'boolean'
    and jsonb_typeof(user_preferences -> 'music') = 'boolean'
    and jsonb_typeof(user_preferences -> 'sceneMotion') = 'boolean'
    and jsonb_typeof(user_preferences -> 'labels') = 'object'
    and (user_preferences -> 'labels') ?& array[
      'places', 'feedback', 'visitors'
    ]
    and jsonb_typeof(user_preferences -> 'labels' -> 'places') = 'boolean'
    and jsonb_typeof(user_preferences -> 'labels' -> 'feedback') = 'boolean'
    and jsonb_typeof(user_preferences -> 'labels' -> 'visitors') = 'boolean'
    and (user_preferences - array[
      'layer', 'autoRotate', 'music', 'sceneMotion', 'labels'
    ]) = '{}'::jsonb
    and ((user_preferences -> 'labels') - array[
      'places', 'feedback', 'visitors'
    ]) = '{}'::jsonb
  );