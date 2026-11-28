export function safeReturnPath(value: unknown, fallback = "/") {
  if (typeof value !== "string" || value.length > 2000 || !value.startsWith("/") ||
      value.startsWith("//") || /[\\\r\n]|%(?:2f|5c|0d|0a)/i.test(value)) return fallback;
  const url = new URL(value, "https://return.invalid");
  if (url.origin !== "https://return.invalid" || url.pathname.startsWith("//") || url.pathname.startsWith("/api/") ||
      ["/login", "/register", "/welcome"].includes(url.pathname)) return fallback;
  return url.pathname + url.search + url.hash;
}
