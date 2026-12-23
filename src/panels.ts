// The Escape key closes what was opened last: the recent rolls, the saved rolls or the sceneries. One press closes one
// of them, however many are open.

/** What closes each open list, the one that was opened last at the end. */
const open: (() => void)[] = [];
let listening = false;

/** Tells that a list opened or closed. `close` is what Escape has to do to close it, always the same function for the same list. */
export function escapeCloses(close: () => void, isOpen: boolean) {
  const at = open.indexOf(close);
  if (at >= 0) open.splice(at, 1);
  if (isOpen) open.push(close);
  if (listening) return;
  listening = true;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open.at(-1)?.(); });
}
