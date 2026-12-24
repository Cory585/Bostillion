// Browsers can block site data, and then even reading localStorage throws.
// The game should still run, just without remembering anything.
export function load(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* not remembered */ }
}
