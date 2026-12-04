const PAGE_ROUTES = new Set([
  'inicio', 'comecar', 'diagnostico', 'diagnostico-adaptativo', 'primeiro-diagnostico', 'laboratorio',
  'avaliacoes', 'aula-1', 'entrar', 'redefinir-senha', 'privacidade', 'configuracoes', 'painel',
]);

const LEGACY_ALIASES = new Map([
  ['hash', 'lab-hash'],
  ['block', 'lab-block'],
  ['chain', 'lab-chain'],
  ['avaliacao', 'avaliacoes'],
  ['estatisticas', 'avaliacoes'],
  ['avaliacoes-niveis', 'avaliacoes'],
  ['avaliacoes-estatisticas', 'avaliacoes'],
  ['diagnostico-inicial', 'primeiro-diagnostico'],
]);

export function resolveRoute(hash, labRoutes) {
  const raw = hash.slice(1).split('?')[0];
  const route = LEGACY_ALIASES.get(raw) ?? raw;
  return PAGE_ROUTES.has(route) || labRoutes.includes(route) ? route : 'inicio';
}

export function resolveSection(route, labRoutes) {
  if (route === 'comecar' || route === 'diagnostico' || route === 'diagnostico-inicial' || route === 'primeiro-diagnostico') return 'inicio';
  if (route === 'aula-1' || labRoutes.includes(route)) return 'laboratorio';
  if (route === 'diagnostico-adaptativo') return 'diagnostico';
  return route;
}

const LOGIN_SECTIONS = ['diagnostico', 'laboratorio', 'avaliacoes'];

/** Diagnostic, Laboratory and Assessments need a signed-in learner; the Home page and the rest stay public. */
export function requiresLogin(route, labRoutes) {
  return LOGIN_SECTIONS.includes(resolveSection(route, labRoutes));
}

/** Lab and assessment work stay locked until the learner completes the first diagnostic on Home. */
export function requiresFirstDiagnostic(route, labRoutes) {
  const section = resolveSection(route, labRoutes);
  return section === 'laboratorio' || section === 'avaliacoes' || route === 'diagnostico-adaptativo';
}

/** Where to go after signing in: the route the visitor asked for, else the usual landing page. */
export function afterLoginHash(returnRoute, firstDiagnosticStatus) {
  if (returnRoute) return '#' + returnRoute;
  return firstDiagnosticStatus === 'not_started' ? '#primeiro-diagnostico' : '#inicio';
}
