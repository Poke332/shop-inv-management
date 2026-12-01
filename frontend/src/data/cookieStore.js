// Shared cookie persistence helpers, one consistent attribute set for
// everything the frontend persists in cookies: Path=/ so every page sees
// the cookies, SameSite=Lax (the cookies are a persistence layer, never
// an auth transport — requests still carry the JWT via the
// Authorization header), and Secure automatically wherever the page is
// served over HTTPS. The 7-day window caps how long persisted state can
// survive: the issued JWTs have no expiry of their own, so this is the
// session-length bound.

const COOKIE_MAX_AGE_S = 7 * 24 * 3600

function cookieOptions() {
  const opts = ['Path=/', 'SameSite=Lax', `Max-Age=${COOKIE_MAX_AGE_S}`]
  if (window.isSecureContext) opts.push('Secure')
  return opts.join('; ')
}

export function setCookie(name, value) {
  document.cookie = `${name}=${encodeURIComponent(value)}; ${cookieOptions()}`
}

export function getCookie(name) {
  const hit = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`))
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null
}

export function deleteCookie(name) {
  document.cookie = `${name}=; Path=/; Max-Age=0`
}
