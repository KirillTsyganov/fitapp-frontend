import { ref } from 'vue'

const API_URL = import.meta.env?.VITE_API_URL ?? ''
const TOKEN_KEY = 'pushlog_jwt'
const user = ref(null)
let authChecked = false
let checkedToken = null
let authVersion = 0
let pendingCheck = null
let onSessionExpired = () => {}

// The router registers how to leave the page when the server stops accepting the token.
export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function hasAuthToken() {
  return !!getToken()
}

export async function authFetch(path, options = {}) {
  const token = getToken()
  const headers = new Headers(options.headers ?? {})

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  })
  // checkAuthStatus handles its own 401; a late response must not end a newer session.
  if (res.status === 401 && token && path !== '/api/auth/me' && getToken() === token) {
    clearSession()
    onSessionExpired()
  }
  return res
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
  authVersion++
  authChecked = false
  checkedToken = null
  pendingCheck = null
  user.value = null
}

function clearSession() {
  authVersion++
  user.value = null
  authChecked = false
  checkedToken = null
  pendingCheck = null
  localStorage.removeItem(TOKEN_KEY)
}

export async function checkAuthStatus() {
  const token = getToken()
  if (authChecked && token === checkedToken) return !!user.value
  if (!token) {
    user.value = null
    authChecked = true
    checkedToken = null
    return false
  }
  if (pendingCheck?.token === token) return pendingCheck.promise

  const version = authVersion
  const promise = (async () => {
    try {
      const res = await authFetch('/api/auth/me')
      const currentUser = res.ok ? await res.json() : null
      // A late response must not overwrite a newer login or logout.
      if (version !== authVersion || getToken() !== token) return checkAuthStatus()
      if (res.ok) {
        user.value = currentUser
        authChecked = true
        checkedToken = token
        return true
      }
      user.value = null
      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem(TOKEN_KEY)
        checkedToken = null
        authChecked = true
      } else {
        // Network/server failures are not proof that the token is invalid.
        checkedToken = null
        authChecked = false
      }
      return false
    } catch {
      if (version !== authVersion || getToken() !== token) return checkAuthStatus()
      user.value = null
      checkedToken = null
      authChecked = false
      return false
    }
  })()
  const currentCheck = { token, promise }
  pendingCheck = currentCheck
  try {
    return await promise
  } finally {
    if (pendingCheck === currentCheck) pendingCheck = null
  }
}

export function useAuth() {
  function logout() {
    clearSession()
    window.location.href = '/login'
  }

  return { user, logout }
}
