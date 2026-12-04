import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chainValidity, countHexChanges, meetsDifficulty, mineBlock, sha256Hex } from '../../main/resources/static/home-tools.js';

test('SHA-256 helper matches standard empty and abc vectors', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('digest comparison counts changed hexadecimal characters', () => {
  assert.equal(countHexChanges('a1b2', 'a3f2'), 2);
  assert.equal(countHexChanges('abc', 'ab'), 3);
});

test('mini mining finds a nonce whose digest meets the chosen target', () => {
  const result = mineBlock('BlockLab', 1);
  assert.ok(result);
  assert.ok(meetsDifficulty(result.hash, 1));
  assert.equal(result.attempts, result.nonce + 1);
  assert.equal(mineBlock('BlockLab', 4, { maxAttempts: 1 }), null);
});

test('tampering breaks the edited block and every following link', () => {
  const original = ['First record', 'Second record', 'Third record'];
  assert.deepEqual(chainValidity(original), [true, true, true]);
  assert.deepEqual(chainValidity(['First record', 'Edited record', 'Third record'], original), [true, false, false]);
  assert.deepEqual(chainValidity(['Edited record', 'Second record', 'Third record'], original), [false, false, false]);
});
