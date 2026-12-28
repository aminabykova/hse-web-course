/*
  FabVocab — server-backed application state.
  Every mutation completes on the server before the interface is updated.
  There is no seed dictionary, offline write queue or localStorage fallback.
*/
import { fetchWords, postWord, putWord, deleteWordRequest, postAnswer } from './api.js';

export class Store {
  #words = [];
  #subscribers = new Set();
  #notifier = null;

  get words() { return this.#words.slice(); }
  get completeWords() { return this.#words.filter((word) => !word.isDraft); }
  getWord(id) { return this.#words.find((word) => word.id === id) ?? null; }
  hasWord(spelling, exceptId = null) {
    const needle = spelling.trim().toLowerCase();
    return this.#words.some((word) => word.id !== exceptId && word.word.toLowerCase() === needle);
  }
  setNotifier(fn) { this.#notifier = typeof fn === 'function' ? fn : null; }
  subscribe(listener) { this.#subscribers.add(listener); return () => this.#subscribers.delete(listener); }
  #commit() { for (const listener of this.#subscribers) listener(this); }
  #report(error) {
    if (this.#notifier) this.#notifier(error.message || 'Something went wrong. Try again.');
    throw error;
  }

  async syncFromServer() {
    try {
      this.#words = await fetchWords();
      this.#commit();
      return true;
    } catch (error) {
      if (this.#notifier) this.#notifier(error.message);
      return false;
    }
  }

  async addWord(values) {
    try {
      const word = await postWord({ ...values, isDraft: false });
      this.#words = [word, ...this.#words];
      this.#commit();
      return word;
    } catch (error) { this.#report(error); }
  }

  async updateWord(id, patch) {
    try {
      const updated = await putWord(id, { ...patch, isDraft: patch.isDraft ?? false });
      this.#words = this.#words.map((word) => word.id === id ? updated : word);
      this.#commit();
      return updated;
    } catch (error) { this.#report(error); }
  }

  async deleteWord(id) {
    try {
      await deleteWordRequest(id);
      this.#words = this.#words.filter((word) => word.id !== id);
      this.#commit();
    } catch (error) { this.#report(error); }
  }

  async setExample(id, example) { return this.updateWord(id, { example }); }

  async recordAnswer(id, isCorrect, direction = 'word', mode = 'regular') {
    try {
      const previous = this.getWord(id);
      const updated = await postAnswer(id, { isCorrect, client: 'web', direction, mode });
      const transition = previous?.status !== 'mastered' && updated.status === 'mastered'
        ? 'mastered'
        : previous?.status === 'mastered' && updated.status !== 'mastered'
          ? 'demoted'
          : 'none';
      this.#words = this.#words.map((word) => word.id === id ? updated : word);
      this.#commit();
      return { transition };
    } catch (error) { this.#report(error); }
  }
}
