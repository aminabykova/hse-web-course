/*
  FabVocab — shared interface constants.
  Dictionary content lives exclusively in YDB and is loaded through the API.
*/

export const COLORS = [
  { id: 'white', label: 'White', heart: '🤍' },
  { id: 'gray', label: 'Gray', heart: '🩶' },
  { id: 'black', label: 'Black', heart: '🖤' },
  { id: 'red', label: 'Red', heart: '❤️' },
  { id: 'yellow', label: 'Yellow', heart: '💛' },
  { id: 'green', label: 'Green', heart: '💚' },
  { id: 'blue', label: 'Blue', heart: '💙' },
  { id: 'pink', label: 'Pink', heart: '🩷' },
];
export const COLOR_IDS = COLORS.map((color) => color.id);
export const PARTS_OF_SPEECH = ['noun', 'verb', 'adjective', 'adverb', 'idiom', 'expression'];
export const STATUS = { NEW: 'new', LEARNING: 'learning', MASTERED: 'mastered' };
export const MASTERY_STREAK = 5;
export const QUESTION_OPTIONS = 4;
export const MIN_WORDS_TO_TRAIN = 5;
export const HARD_MODE_MIN_PER_COLOR = 4;
export const DUSTY_AFTER_DAYS = 30;
export const SESSION_KEY = 'fabvocab.session.v1';
export const FEEDBACK = {
  correct: ['Nailed it!', 'Easy.', 'Yep.', "Chef's kiss."],
  wrong: ['Ouch. It happens — this one will stick, promise.', 'Not this time.', 'So close!'],
  toastAdded: ['Locked in. Next victim?', 'Saved. Go catch another.'],
};
export const ASSESSMENTS = [
  { min: 0.9, text: 'Nailed basically all of it.' },
  { min: 0.7, text: 'Not bad, not bad at all.' },
  { min: 0.5, text: 'Middling — but progress is progress.' },
  { min: 0, text: "Rough one. They'll stick eventually." },
];
