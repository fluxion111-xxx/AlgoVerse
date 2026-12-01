import "server-only";

const loopbackAuthority = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export function allowNonCommercialReading(headers: Headers, authority?: string) {
  const host = headers.get("host") ?? "";
  const forwarded = headers.get("x-forwarded-host");
  return process.env.NODE_ENV === "development" &&
    process.env.ALGOVERSE_RESOURCE_NONCOMMERCIAL_PREVIEW === "true" &&
    loopbackAuthority.test(host) && (authority === undefined || loopbackAuthority.test(authority)) &&
    (!forwarded || loopbackAuthority.test(forwarded));
}
