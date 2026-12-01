export function countLearningEvent(event) {
  void fetch('/api/analytics/events', {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
  }).catch(() => {
    // Learning still works when these counts are unavailable.
  });
}
