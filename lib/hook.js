// Public https only: no IP literals, local names or custom ports, so the server cannot be pointed at internal hosts.
// shortcut: checks the URL text only, not where the name resolves; fine on Vercel (no private network), add a DNS check if self-hosted.
export function hookUrl(w) {
  let u; try { u = new URL(w); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || u.port || u.username || u.password || !h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || h === "localhost" || /\.(local|internal|localhost)$/.test(h)) return null;
  return u.toString().slice(0, 300);
}

