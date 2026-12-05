import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLegacyRandomVisitorName,
  randomVisitorName,
  visitorNameGroups,
  visitorNames
} from '../src/visitor-name-config.js';

test('visitor name config includes at least 50 unique display names across themes', () => {
  assert.ok(visitorNames.length >= 50);
  assert.equal(new Set(visitorNames).size, visitorNames.length);
  assert.deepEqual(Object.keys(visitorNameGroups), ['guests', 'travel', 'faraway', 'lotus']);
  for (const name of visitorNames) {
    assert.ok(name.trim().length > 0);
    assert.ok(name.length <= 36, `${name} dài hơn giới hạn tên hiển thị`);
  }
});

test('random visitor names come from config and avoid the current generated name', () => {
  assert.equal(randomVisitorName('', () => 0), visitorNames[0]);
  assert.equal(
    randomVisitorName('', () => 0.999_999),
    visitorNames[visitorNames.length - 1]
  );
  assert.notEqual(randomVisitorName(visitorNames[0], () => 0), visitorNames[0]);
});

test('legacy hexadecimal guest names are recognized for migration', () => {
  assert.equal(isLegacyRandomVisitorName('Du khách C946'), true);
  assert.equal(isLegacyRandomVisitorName('du khách a0f9'), true);
  assert.equal(isLegacyRandomVisitorName('Khách Ghé Làng Sen'), false);
});
