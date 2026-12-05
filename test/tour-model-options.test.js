import test from 'node:test';
import assert from 'node:assert/strict';
import { personVariants, vendorVariants } from '../src/models/people.js';
import { planeVariants } from '../src/models/toy-plane.js';
import {
  normalizeTourActorVariant,
  tourModelOptions,
  tourModelVariants
} from '../src/tour-model-options.js';

const importedTourVariants = [
  'poly-adventurer',
  'poly-swat',
  'poly-business-man',
  'poly-witch'
];

test('tour model catalog matches available online actors', () => {
  const onlinePeople = personVariants.filter(
    variant => variant !== 'security' && !vendorVariants.includes(variant)
  );
  assert.deepEqual(tourModelVariants('walk'), [...onlinePeople, ...importedTourVariants]);
  assert.deepEqual(tourModelVariants('fly'), [...planeVariants]);
  assert.equal(tourModelOptions.walk[0].id, null);
  assert.equal(tourModelOptions.fly[0].id, null);
});

test('tour model variants normalize automatic and unsupported selections', () => {
  assert.equal(normalizeTourActorVariant('walk', ' ao-dai '), 'ao-dai');
  assert.equal(normalizeTourActorVariant('fly', 'sunbird'), 'sunbird');
  assert.equal(normalizeTourActorVariant('walk', 'poly-witch'), 'poly-witch');
  assert.equal(normalizeTourActorVariant('walk', ''), null);
  assert.equal(normalizeTourActorVariant('walk', 'security'), null);
  assert.equal(normalizeTourActorVariant('fly', 'ao-dai'), null);
  assert.equal(normalizeTourActorVariant('unknown', 'classic'), null);
});
