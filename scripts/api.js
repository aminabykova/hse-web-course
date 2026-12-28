/* FabVocab — authenticated REST API client. No dictionary data is stored locally. */
import { SESSION_KEY } from './data.js';

export const API_BASE_URL = 'https://d5d0gc015c4cuv4g8bgv.ccx97b51.apigw.yandexcloud.net';

export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export function sessionToken() {
  return localStorage.getItem(SESSION_KEY) || '';
}

export function saveSession(token) {
  localStorage.setItem(SESSION_KEY, token);
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function requireSession() {
  if (!sessionToken()) {
    location.href = 'auth.html';
    throw new ApiError('auth', 'Sign in to continue.', 401);
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  if (auth) requireSession();
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer ${sessionToken()}`;
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('network', 'The server is unreachable. Check your connection and try again.');
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { throw new ApiError('parse', 'The server returned an unreadable response.', response.status); }
  }
  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearSession();
      location.href = 'auth.html';
    }
    throw new ApiError('http', data?.error || `Request failed (${response.status}).`, response.status);
  }
  return data;
}

export function signUp(email, password) {
  return request('/auth/signup', { method: 'POST', body: { email, password }, auth: false });
}
export function logIn(email, password) {
  return request('/auth/login', { method: 'POST', body: { email, password }, auth: false });
}
export function logOut() {
  return request('/auth/logout', { method: 'POST', body: {} }).finally(clearSession);
}
export function fetchAccount() { return request('/auth/me'); }
export function createLinkCode() { return request('/auth/link-code', { method: 'POST', body: {} }); }
export function setDaily(enabled) { return request('/account/daily', { method: 'PATCH', body: { enabled } }); }
export async function fetchWords() { return request('/words'); }
export function postWord(values) { return request('/words', { method: 'POST', body: values }); }
export function putWord(id, patch) { return request(`/words/${encodeURIComponent(id)}`, { method: 'PUT', body: patch }); }
export function deleteWordRequest(id) { return request(`/words/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
export function postAnswer(id, answer) { return request(`/words/${encodeURIComponent(id)}/answer`, { method: 'POST', body: answer }); }
export function generateExample(wordId) { return request('/ai/example', { method: 'POST', body: { wordId } }); }
export function generateDefinition(word) { return request('/ai/define', { method: 'POST', body: { word } }); }
