/*
  FabVocab — application state container.

  A single source of truth for the dictionary, shared across all four pages
  via localStorage. The Store owns the `words` array, exposes intent-named
  actions that mutate it, persists after every change, and notifies
  subscribers so the DOM can re-render from state (unidirectional flow:
  event → action → persist → notify → render).

  HW #5: the Store also synchronises with the backend REST API through
  api.js — `syncFromServer()` pulls the remote dictionary (GET), and every
  mutation is mirrored to the server in the background (POST/PUT/DELETE).
  The UI updates optimistically and localStorage remains the offline
  fallback; failures are surfaced through the registered notifier.
*/

import { SEED_WORDS, STORAGE_KEY } from './data.js';
import { loadWords, saveWords } from './storage.js';
import { createWord, applyAnswer } from './model.js';
import { fetchWords, postWord, putWord, deleteWordRequest, toAppWord, ApiError } from './api.js';

export class Store {
  #words;
  #subscribers = new Set();
  #saveOk = true;
  // Ids the server knows about (learned from GET syncs and POST responses).
  // Only these words get PUT/DELETE calls; purely local words stay offline.
  #serverIds = new Set();
  // User-facing error reporter, set by the page controller (e.g. a toast).
  #notifier = null;

  constructor() {
    // Load validated words, or fall back to a deep copy of the seed.
    const loaded = loadWords();
    this.#words = loaded ?? SEED_WORDS.map((word) => ({ ...word, examples: [...word.examples] }));
    if (!loaded) this.#persist();

    // Another tab may write to the same storage key. The `storage` event
    // fires in every tab except the one that made the change, so reloading
    // here merges the other tab's writes without ping-ponging.
    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY) return;
      const reloaded = loadWords();
      this.#words = reloaded ?? [];
      this.#saveOk = true;
      for (const listener of this.#subscribers) listener(this);
    });
  }

  /** @returns {Array} a shallow copy so callers can't mutate state directly. */
  get words() {
    return this.#words.slice();
  }

  /** Did the last write to storage succeed? The UI can surface failures. */
  get saveOk() {
    return this.#saveOk;
  }

  /** Find a single word by id (or null). */
  getWord(id) {
    return this.#words.find((word) => word.id === id) ?? null;
  }

  /** True when a word already exists with this spelling (case-insensitive). */
  hasWord(spelling, exceptId = null) {
    const needle = spelling.trim().toLowerCase();
    return this.#words.some(
      (word) => word.id !== exceptId && word.word.toLowerCase() === needle,
    );
  }

  /**
   * Register a user-facing error reporter (e.g. a toast). Called with a
   * friendly message whenever a background API request fails. Without a
   * notifier, failures are logged to the console.
   */
  setNotifier(fn) {
    this.#notifier = typeof fn === 'function' ? fn : null;
  }

  /* ----------------------------- actions ----------------------------- */

  /** Add a new word built from raw form values. @returns the created word. */
  addWord(values) {
    const word = createWord(values);
    this.#words = [word, ...this.#words];
    this.#commit();

    // Optimistic UI: the word is already visible. Now persist it remotely
    // and, on success, swap the temporary local id for the server id so
    // later updates/deletes target the right record.
    postWord(values)
      .then((created) => {
        const synced = toAppWord(created, this.getWord(word.id) ?? word);
        this.#serverIds.add(synced.id);
        this.#words = this.#words.map((item) => (item.id === word.id ? synced : item));
        this.#commit();
      })
      .catch((error) => this.#reportApiError(error, 'saved locally only'));
    return word;
  }

  /** Patch an existing word by id with the given fields. */
  updateWord(id, patch) {
    this.#words = this.#words.map((word) =>
      word.id === id ? { ...word, ...patch } : word,
    );
    this.#commit();

    if (this.#serverIds.has(id)) {
      const updated = this.getWord(id);
      putWord(id, updated).catch((error) => this.#reportApiError(error, 'the change is local only'));
    }
  }

  /** Remove a word by id. */
  deleteWord(id) {
    const wasOnServer = this.#serverIds.delete(id);
    this.#words = this.#words.filter((word) => word.id !== id);
    this.#commit();

    if (wasOnServer) {
      deleteWordRequest(id).catch((error) => this.#reportApiError(error, 'it may reappear after a sync'));
    }
  }

  /* ------------------------- server synchronisation ------------------ */

  /**
   * Pull the dictionary from the backend (GET /words) and merge it into
   * state: server records win, local-only fields (pos, definition, practice
   * counters) are recovered by matching spelling, and words the server has
   * never seen stay local. On failure the app keeps working from
   * localStorage — that is the deliberate offline fallback.
   */
  async syncFromServer() {
    try {
      const serverWords = await fetchWords();
      const localBySpelling = new Map(
        this.#words.map((word) => [word.word.toLowerCase(), word]),
      );
      const merged = serverWords.map((record) =>
        toAppWord(record, localBySpelling.get(String(record.word).toLowerCase()) ?? null),
      );
      const syncedSpellings = new Set(merged.map((word) => word.word.toLowerCase()));
      const localOnly = this.#words.filter(
        (word) => !this.#serverIds.has(word.id) && !syncedSpellings.has(word.word.toLowerCase()),
      );
      this.#serverIds = new Set(merged.map((word) => word.id));
      this.#words = [...merged, ...localOnly];
      this.#commit();
      return true;
    } catch (error) {
      this.#reportApiError(error, 'showing the locally stored dictionary');
      return false;
    }
  }

  /** Append an example to a word (used on the detail screen). */
  addExample(id, text) {
    const clean = text.trim();
    if (!clean) return;
    const word = this.getWord(id);
    if (!word) return;
    this.updateWord(id, { examples: [...word.examples, clean] });
  }

  /** Record a quiz answer, updating streak/status/stats via the model. */
  recordAnswer(id, isCorrect) {
    const word = this.getWord(id);
    if (!word) return { transition: 'none' };
    const { word: next, transition } = applyAnswer(word, isCorrect);
    this.updateWord(id, next);
    return { transition };
  }

  /* --------------------------- subscriptions -------------------------- */

  /** Subscribe to state changes. @returns an unsubscribe function. */
  subscribe(listener) {
    this.#subscribers.add(listener);
    return () => this.#subscribers.delete(listener);
  }

  /* ----------------------------- internals ---------------------------- */

  #commit() {
    this.#persist();
    for (const listener of this.#subscribers) listener(this);
  }

  #persist() {
    this.#saveOk = saveWords(this.#words);
  }

  /** Surface an API failure to the user (via notifier) and the console. */
  #reportApiError(error, fallbackNote) {
    const reason = error instanceof ApiError ? error.message : 'Something went wrong.';
    if (this.#notifier) {
      this.#notifier(`Couldn't reach the server — ${fallbackNote}.`);
    }
    console.warn('[FabVocab API]', reason, fallbackNote);
  }
}
