/*
  FabVocab — backend API client (HW #5).

  Thin fetch wrapper around the FabVocab REST API (Yandex Cloud Functions +
  API Gateway + YDB, see Yandex-Cloud-Infra.md). All network code lives here,
  separated from the UI: controllers and the Store never call fetch directly.

  Every function checks the HTTP status and throws a typed ApiError on
  non-2xx responses, network failures, or unparseable bodies — callers catch
  and surface a user-facing message, falling back to local data.

  The server schema is smaller than the app's word record (no part of
  speech, no definition, no counters), so mapping helpers below convert in
  both directions, and the Store merges server records with local-only
  fields matched by spelling.
*/

import { STATUS, COLOR_IDS } from './data.js';

/** Base URL of the deployed API (API Gateway, see Yandex-Cloud-Infra.md). */
export const API_BASE_URL = 'https://d5d0gc015c4cuv4g8bgv.ccx97b51.apigw.yandexcloud.net';

/**
 * Typed API error. `code` tells the failure class apart:
 *   'network' — fetch itself rejected (offline, DNS, CORS, timeout);
 *   'http'    — the server answered with a non-2xx status (`status` set);
 *   'parse'   — a 2xx response whose body was not valid JSON.
 */
export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

/** One fetch with JSON handling and status checking; throws ApiError. */
async function request(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('network', 'The server is unreachable — check your connection.');
  }

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError('parse', 'The server sent a response we could not read.', response.status);
    }
  }

  if (!response.ok) {
    const detail = data && typeof data.error === 'string' ? ` ${data.error}` : '';
    throw new ApiError('http', `The server answered with an error (${response.status}).${detail}`, response.status);
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Mapping between the server schema and the app word record           */
/* ------------------------------------------------------------------ */

/** YYYY-MM-DD from an ISO timestamp (or null). */
function datePart(iso) {
  return typeof iso === 'string' && iso ? iso.slice(0, 10) : null;
}

/**
 * Convert a server record into a full app word. Fields the server does not
 * store (pos, definition, practice counters) are recovered from `local`,
 * the matching local record (matched by spelling), or sensible defaults.
 */
export function toAppWord(serverWord, local = null) {
  const translation = typeof serverWord.translation === 'string' ? serverWord.translation : '';
  const examples = local?.examples?.length
    ? [...local.examples]
    : serverWord.example
      ? [serverWord.example]
      : [];
  return {
    id: serverWord.id,
    word: serverWord.word,
    pos: local?.pos ?? 'noun',
    // The server stores any string; the app only knows its 8 palette ids,
    // and storage validation would drop a word with an unknown color.
    color: COLOR_IDS.includes(serverWord.color) ? serverWord.color : (local?.color ?? 'white'),
    definition: local?.definition ?? translation,
    translation,
    examples,
    status: Object.values(STATUS).includes(serverWord.status) ? serverWord.status : STATUS.NEW,
    streak: Number.isFinite(serverWord.streak) ? serverWord.streak : 0,
    timesPracticed: local?.timesPracticed ?? 0,
    correctCount: local?.correctCount ?? 0,
    dateAdded: datePart(serverWord.createdAt) ?? new Date().toISOString().slice(0, 10),
    lastPracticed: datePart(serverWord.lastAnsweredAt),
    masteredDate: local?.masteredDate ?? null,
    language: 'en',
  };
}

/** Body for POST /words from raw form values. */
export function toCreatePayload({ word, color, translation = '', definition = '', example = '' }) {
  return {
    word: word.trim(),
    // The server schema has no `definition`; the translation field carries
    // the translation when present, otherwise the definition.
    translation: (translation || definition).trim(),
    color,
    example: example.trim() || null,
  };
}

/**
 * Body for PUT /words/{id} from a full app word. Sends the whole server-side
 * projection (the API treats PUT as a partial update, so extra fields are
 * simply the current state).
 */
export function toUpdatePayload(word) {
  return {
    word: word.word,
    translation: word.translation || word.definition,
    color: word.color,
    example: word.examples[0] ?? null,
    status: word.status,
    streak: word.streak,
    lastAnsweredAt: word.lastPracticed ? new Date(word.lastPracticed).toISOString() : null,
  };
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

/** GET /words — fetch every word from the server. @returns {Promise<Array>} */
export async function fetchWords() {
  const data = await request('/words');
  return Array.isArray(data) ? data : [];
}

/** POST /words — create a word. @returns {Promise<object>} the created server record (with its id). */
export function postWord(values) {
  return request('/words', { method: 'POST', body: toCreatePayload(values) });
}

/** PUT /words/{id} — update a word's server-side fields. @returns {Promise<object>} the updated record. */
export function putWord(id, word) {
  return request(`/words/${encodeURIComponent(id)}`, { method: 'PUT', body: toUpdatePayload(word) });
}

/** DELETE /words/{id}. @returns {Promise<object>} */
export function deleteWordRequest(id) {
  return request(`/words/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
