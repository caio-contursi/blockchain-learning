const PAGE_ROUTES = new Set([
  'inicio', 'comecar', 'diagnostico', 'diagnostico-inicial', 'diagnostico-adaptativo', 'primeiro-diagnostico', 'laboratorio',
  'avaliacoes', 'aula-1', 'entrar', 'confirmar-email', 'redefinir-senha', 'privacidade', 'configuracoes',
]);

const LEGACY_ALIASES = new Map([
  ['hash', 'lab-hash'],
  ['block', 'lab-block'],
  ['chain', 'lab-chain'],
  ['avaliacao', 'avaliacoes'],
  ['estatisticas', 'avaliacoes'],
  ['avaliacoes-niveis', 'avaliacoes'],
  ['avaliacoes-estatisticas', 'avaliacoes'],
]);

export function resolveRoute(hash, labRoutes) {
  const raw = hash.slice(1);
  const route = LEGACY_ALIASES.get(raw) ?? raw;
  return PAGE_ROUTES.has(route) || labRoutes.includes(route) ? route : 'inicio';
}

export function resolveSection(route, labRoutes) {
  if (route === 'comecar') return 'inicio';
  if (route === 'aula-1' || labRoutes.includes(route)) return 'laboratorio';
  if (['diagnostico-inicial', 'diagnostico-adaptativo', 'primeiro-diagnostico'].includes(route)) return 'diagnostico';
  return route;
}
