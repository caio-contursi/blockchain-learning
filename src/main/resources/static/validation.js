const nicknameCharacters = /[^A-Za-z0-9_-]/;
const reservedNicknames = new Set([
  'admin', 'administrator', 'administrador', 'ajuda', 'blocklab', 'block-lab', 'bloco-lab',
  'help', 'moderador', 'moderator', 'root', 'sistema', 'staff', 'suporte', 'support', 'system',
]);

export function validatePassword(password = '', email = '', nickname = '') {
  const value = password ?? '';
  const problems = [];
  if ([...value].length < 10) problems.push('password.minLength');
  if (new TextEncoder().encode(value).length > 72) problems.push('password.maxBytes');
  if (!/\p{Lu}/u.test(value)) problems.push('password.uppercase');
  if (!/\p{Ll}/u.test(value)) problems.push('password.lowercase');
  if (!/\p{Nd}/u.test(value)) problems.push('password.number');
  if (!/[\p{P}\p{S}]/u.test(value)) problems.push('password.symbol');

  const folded = value.toLowerCase();
  const address = (email ?? '').trim();
  const separator = address.lastIndexOf('@');
  if (separator > 0 && folded.includes(address.slice(0, separator).toLowerCase())) {
    problems.push('password.containsEmail');
  }
  if (nickname && folded.includes(nickname.toLowerCase())) {
    problems.push('password.containsNickname');
  }
  return problems;
}

export function validateNickname(nickname = '') {
  const value = nickname ?? '';
  const problems = [];
  if (value.length < 3 || value.length > 20) problems.push('nickname.length');
  if (nicknameCharacters.test(value)) problems.push('nickname.characters');
  if (reservedNicknames.has(value.toLowerCase())) problems.push('nickname.reserved');
  return problems;
}
