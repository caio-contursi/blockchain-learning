/** Goal 23 (ASM-08): the first diagnostic's answer review, a protected page of its own. */
export const REVIEW_ROUTE = 'diagnostico-revisao';

const PAGE_ROUTES = new Set([
  'inicio', 'comecar', 'diagnostico', 'diagnostico-adaptativo', 'primeiro-diagnostico', 'laboratorio',
  'avaliacoes', 'carreira', 'aula-1', 'entrar', 'redefinir-senha', 'privacidade', 'configuracoes', 'painel',
  REVIEW_ROUTE,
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
  if (route === 'comecar' || route === 'diagnostico' || route === 'diagnostico-inicial' || route === 'primeiro-diagnostico'
      || route === REVIEW_ROUTE) return 'inicio';
  if (route === 'aula-1' || labRoutes.includes(route)) return 'laboratorio';
  if (route === 'diagnostico-adaptativo') return 'diagnostico';
  return route;
}

const LOGIN_SECTIONS = ['diagnostico', 'avaliacoes'];

/** The adaptive Diagnostic and Assessments need a signed-in learner; Home and the Laboratory (Lesson 1 and the six simulators, Goal 19) stay public. */
export function requiresLogin(route, labRoutes) {
  return LOGIN_SECTIONS.includes(resolveSection(route, labRoutes));
}

/** Assessment work stays locked until the learner completes the first diagnostic on Home; the Laboratory is open before it (Goal 19). */
export function requiresFirstDiagnostic(route, labRoutes) {
  return resolveSection(route, labRoutes) === 'avaliacoes' || route === 'diagnostico-adaptativo';
}

/** Who may save a finished class: a guest is invited to sign in, a learner without the first diagnostic to take it. */
export function classCompletionGate(signedIn, firstDiagnosticStatus) {
  if (!signedIn) return 'signin';
  return firstDiagnosticStatus === 'completed' ? null : 'diagnostic';
}

/** Where to go after signing in: the route the visitor asked for, else the usual landing page. */
export function afterLoginHash(returnRoute, firstDiagnosticStatus) {
  if (returnRoute) return '#' + returnRoute;
  return firstDiagnosticStatus === 'not_started' ? '#primeiro-diagnostico' : '#inicio';
}
