alter table vivu.profiles
  add column if not exists walk_actor_variant text,
  add column if not exists fly_actor_variant text;

alter table vivu.profiles
  drop constraint if exists profiles_walk_actor_variant_valid;

alter table vivu.profiles
  add constraint profiles_walk_actor_variant_valid
  check (
    walk_actor_variant is null
    or walk_actor_variant in (
      'classic',
      'ao-dai',
      'boy-cap',
      'boy-overalls',
      'girl-pigtails',
      'girl-bob',
      'young-man-street',
      'young-man-casual',
      'young-woman-skirt',
      'young-woman-jeans',
      'elder-man',
      'elder-woman',
      'soldier',
      'doctor',
      'farmer'
    )
  );

alter table vivu.profiles
  drop constraint if exists profiles_fly_actor_variant_valid;

alter table vivu.profiles
  add constraint profiles_fly_actor_variant_valid
  check (
    fly_actor_variant is null
    or fly_actor_variant in ('classic', 'sunbird', 'biplane')
  );