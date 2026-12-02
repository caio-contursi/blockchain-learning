import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateNickname, validatePassword } from '../../main/resources/static/validation.js';

test('checks password composition locally and leaves the common-password check to the server', () => {
  assert.deepEqual(validatePassword('senha123'), ['password.minLength', 'password.uppercase', 'password.symbol']);
  assert.deepEqual(validatePassword('Abcdef1234 '), ['password.symbol']);
  assert.deepEqual(validatePassword('Bl0ck!Lab-2026', 'leitor@example.test', 'aluno_01'), []);
  assert.deepEqual(validatePassword('LEITOR-Aluno_01!9', 'Leitor@example.test', 'ALUNO_01'),
    ['password.containsEmail', 'password.containsNickname']);
});

test('counts code points for the minimum and UTF-8 bytes for the maximum', () => {
  assert.deepEqual(validatePassword('Aa1!' + '😀'.repeat(17)), []);
  assert.deepEqual(validatePassword('Aa1!' + '😀'.repeat(18)), ['password.maxBytes']);
  assert.deepEqual(validatePassword('Aa1!' + '😀'.repeat(5)), ['password.minLength']);
});

test('checks nickname length, characters, and reserved names without requesting availability', () => {
  assert.deepEqual(validateNickname('ab'), ['nickname.length']);
  assert.deepEqual(validateNickname('a'.repeat(21)), ['nickname.length']);
  assert.deepEqual(validateNickname('nick\n'), ['nickname.characters']);
  assert.deepEqual(validateNickname('SuPoRtE'), ['nickname.reserved']);
  assert.deepEqual(validateNickname('Rede-01_BR'), []);
});
