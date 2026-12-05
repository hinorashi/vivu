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
      'farmer',
      'poly-adventurer',
      'poly-swat',
      'poly-business-man',
      'poly-witch'
    )
  );