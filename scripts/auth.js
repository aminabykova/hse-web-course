/* FabVocab — login and registration controller. */
import { signUp, logIn, saveSession } from './api.js';

let mode = 'login';
const form = document.querySelector('#auth-form');
const errorNode = document.querySelector('#auth-error');

function setMode(next) {
  mode = next;
  const signup = mode === 'signup';
  document.querySelector('#auth-heading').textContent = signup ? 'Make words stick' : 'Welcome back';
  document.querySelector('#auth-intro').textContent = signup ? 'Create your personal colour-coded dictionary.' : 'Your words are waiting.';
  document.querySelector('#auth-submit').textContent = signup ? 'Create account' : 'Log in';
  document.querySelector('#password').autocomplete = signup ? 'new-password' : 'current-password';
  document.querySelector('#password-note').hidden = !signup;
  for (const id of ['login', 'signup']) {
    const active = id === mode;
    document.querySelector(`#${id}-tab`).classList.toggle('is-active', active);
    document.querySelector(`#${id}-tab`).setAttribute('aria-selected', String(active));
  }
  errorNode.hidden = true;
}

document.querySelector('#login-tab').addEventListener('click', () => setMode('login'));
document.querySelector('#signup-tab').addEventListener('click', () => setMode('signup'));
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = document.querySelector('#auth-submit');
  errorNode.hidden = true;
  submit.disabled = true;
  try {
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || password.length < 8) throw new Error('Enter a valid email and a password of at least 8 characters.');
    const result = mode === 'signup' ? await signUp(email, password) : await logIn(email, password);
    saveSession(result.token);
    location.href = 'index.html';
  } catch (error) {
    errorNode.textContent = error.message;
    errorNode.hidden = false;
  } finally {
    submit.disabled = false;
  }
});
