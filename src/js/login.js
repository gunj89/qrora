import { account, ID, configured } from '../lib/appwrite.js';
import { $, errMessage } from '../lib/util.js';

let mode = 'signin';
const form = $('#auth'), err = $('#err'), submit = $('#submit');

function setMode(m) {
  mode = m;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $('#name-wrap').hidden = m !== 'signup';
  $('#password').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
  submit.textContent = m === 'signup' ? 'Create account' : 'Sign in';
  $('#hint').textContent = m === 'signup' ? 'At least 8 characters.' : '';
  err.hidden = true;
  if (location.hash !== '#' + m) history.replaceState(null, '', '#' + m);
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
setMode(location.hash === '#signup' ? 'signup' : 'signin');

if (!configured()) {
  err.textContent = 'Appwrite is not configured yet. Add VITE_APPWRITE_PROJECT_ID to your environment (see README).';
  err.hidden = false;
} else {
  account.get().then(() => location.replace('app.html')).catch(() => {});
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  err.hidden = true;
  const email = $('#email').value.trim(), password = $('#password').value;
  submit.disabled = true;
  try {
    if (mode === 'signup') {
      await account.create({ userId: ID.unique(), email, password, name: $('#name').value.trim() || undefined });
    }
    await account.createEmailPasswordSession({ email, password });
    location.replace('app.html');
  } catch (ex) {
    err.textContent = errMessage(ex);
    err.hidden = false;
    submit.disabled = false;
  }
});
