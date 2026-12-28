/**
 * Sanitizador defensivo para HTML promocional (ex.: pop-up customizada).
 * Remove tags executáveis, handlers inline (on*), e URLs perigosas (javascript:, vbscript:, data:text/html).
 */
export function sanitizePopupHtml(rawHtml: string): string {
  if (typeof rawHtml !== "string" || !rawHtml.trim()) return "";

  let html = rawHtml.slice(0, 30000);

  // Remove blocos perigosos completos com seu conteúdo
  html = html.replace(
    /<\s*(script|iframe|object|embed|applet|form|svg|math|noscript|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ""
  );

  // Remove tags soltas / self-closing perigosas
  html = html.replace(
    /<\s*\/?\s*(script|iframe|object|embed|applet|form|input|textarea|select|meta|link|base|svg|math|noscript|template)\b[^>]*>/gi,
    ""
  );

  // Remove comentários HTML (evita truques de parser)
  html = html.replace(/<!--[\s\S]*?-->/g, "");

  // Remove atributos de evento inline (onclick, onerror, onload, onmouseover, etc.)
  html = html.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Remove srcdoc (pode injetar documento HTML inteiro)
  html = html.replace(/\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Bloqueia esquemas perigosos em href/src/action/formaction/xlink:href
  html = html.replace(
    /(\s+(?:href|src|action|formaction|xlink:href)\s*=\s*["']?)\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"'\s>]*/gi,
    "$1#"
  );

  // Bloqueia expression() e url(javascript:...) em inline styles
  html = html.replace(/expression\s*\([^)]*\)/gi, "");
  html = html.replace(/url\s*\(\s*["']?\s*(?:javascript|vbscript):[^)]*\)/gi, "none");

  return html.trim();
}
