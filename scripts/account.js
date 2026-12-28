/* FabVocab — account, Telegram linking and daily delivery settings. */
import { fetchAccount, createLinkCode, setDaily, logOut } from './api.js';

let account;
const statusNode = document.querySelector('#account-status');
const dailyButton = document.querySelector('#daily-button');

function status(message, type = 'info') {
  statusNode.textContent = message;
  statusNode.dataset.type = type;
  statusNode.hidden = !message;
}

function render() {
  document.querySelector('#account-email').textContent = account.user.email;
  document.querySelector('#telegram-status').textContent = account.telegram.connected
    ? `Connected${account.telegram.username ? ` as @${account.telegram.username}` : ''}.`
    : 'Not connected yet.';
  dailyButton.setAttribute('aria-checked', String(account.user.dailyEnabled));
  dailyButton.disabled = false;
}

async function load() {
  try {
    account = await fetchAccount();
    render();
  } catch (error) {
    status(error.message, 'error');
  }
}

document.querySelector('#link-button').addEventListener('click', async () => {
  const button = document.querySelector('#link-button');
  button.disabled = true;
  try {
    const result = await createLinkCode();
    document.querySelector('#link-code').textContent = result.code;
    status(`Send /link ${result.code} to your FabVocab bot.`);
  } catch (error) {
    status(error.message, 'error');
  } finally {
    button.disabled = false;
  }
});

dailyButton.addEventListener('click', async () => {
  dailyButton.disabled = true;
  try {
    const result = await setDaily(!account.user.dailyEnabled);
    account.user.dailyEnabled = result.dailyEnabled;
    render();
    status('Setting saved.', 'success');
  } catch (error) {
    status(error.message, 'error');
  } finally {
    dailyButton.disabled = false;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  try {
    await logOut();
  } finally {
    location.href = 'auth.html';
  }
});

load();
