// Session persistence for the web app.
//
// The live copy of the session is sessionStorage (per-tab, wiped when the
// tab closes — the browser's native session semantics). The cookie copy is
// what SURVIVES close/reopen: on boot, an empty sessionStorage rehydrates
// from the cookies, so opening the site again finds the user still logged
// in. Sign-out clears both.
//
// The cookie is NOT an auth transport: every request still carries the
// JWT via the Authorization header (exactly like the mobile app), so the
// CORS config, the backend, and the mobile app are all untouched. The
// cookie is purely the persistence layer.

import { setCookie, getCookie, deleteCookie } from './cookieStore.js'

const TOKEN_KEY = 'sunset.final-project.access-token'
const USER_KEY = 'sunset.final-project.http-user'
const TOKEN_COOKIE = 'sunset_token'
const USER_COOKIE = 'sunset_user'

const listeners = new Set()

export function token() {
  const live = sessionStorage.getItem(TOKEN_KEY)
  if (live) return live
  // Fresh tab (storage wiped on close) — rehydrate from the cookie.
  const cookie = getCookie(TOKEN_COOKIE)
  if (cookie) sessionStorage.setItem(TOKEN_KEY, cookie)
  return cookie
}

export function profile() {
  if (sessionStorage.getItem(USER_KEY) != null) {
    try {
      return JSON.parse(sessionStorage.getItem(USER_KEY) || 'null')
    } catch {
      return null
    }
  }
  const cookie = getCookie(USER_COOKIE)
  if (cookie != null) sessionStorage.setItem(USER_KEY, cookie)
  try {
    return JSON.parse(cookie || 'null')
  } catch {
    return null
  }
}

export function saveAuth(result) {
  sessionStorage.setItem(TOKEN_KEY, result.token)
  sessionStorage.setItem(USER_KEY, JSON.stringify(result.user))
  setCookie(TOKEN_COOKIE, result.token)
  setCookie(USER_COOKIE, JSON.stringify(result.user))
}

export function saveProfile(user) {
  sessionStorage.setItem(USER_KEY, JSON.stringify(user))
  setCookie(USER_COOKIE, JSON.stringify(user))
  for (const notify of listeners) notify()
}

export function clearAuth() {
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USER_KEY)
  deleteCookie(TOKEN_COOKIE)
  deleteCookie(USER_COOKIE)
  for (const notify of listeners) notify()
}

export function onAuthChange(notify) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
