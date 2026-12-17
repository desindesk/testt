// Runs before first paint so a saved appearance never flashes the other theme. Kept external for the desktop CSP.
try {
  var saved = localStorage.getItem('cwos-appearance-preference');
  if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
} catch (_) {
  // Storage can be unavailable; the system appearance still applies.
}
