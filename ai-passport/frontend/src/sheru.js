// /sheru-bhai — the Sheru Bhai Club Card maker, where the Sheru Bhai website's "Buy now" lands.
// Name → photo → their card, drawn here (clubcard.js) but shown blurred: no download. "Order now" opens
// /sheru-bhai-checkout, which reads the same name + photo (localStorage 'sb-card') and makes the real card, with its
// member number, once the order is paid. The card is part of the X3 order and is never sold on its own.
import { renderClubCard, cardPhoto } from './clubcard.js';

const $ = (s) => document.querySelector(s);
const KEY = 'sb-card';
const NAME_OK = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;

const st = { name: '', photo: null, url: '' };
try {
  const v = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (v && typeof v.name === 'string') st.name = v.name;
  if (v && typeof v.photo === 'string') st.photo = v.photo;
} catch {}

// keep any campaign tags (?utm_…) on the way to the checkout
$('#sbOrder').href = '/sheru-bhai-checkout' + location.search;

function since() {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
}
function err(id, text) {
  $(id).textContent = text || '';
}
function step(which) {
  $('#sbStepName').hidden = which !== 'name';
  $('#sbStepPhoto').hidden = which !== 'photo';
  $('#sbStepReady').hidden = which !== 'ready';
  const n = which === 'name' ? 1 : which === 'photo' ? 2 : 3;
  $('#sbProgT').textContent = n === 3 ? 'Ready to order' : `Step ${n} of 2`;
  document.querySelectorAll('.sb-prog-bars i').forEach((i) => i.classList.toggle('is-on', Number(i.dataset.bar) <= n));
}
function showPhoto() {
  const ph = $('#sbDropPh');
  if (!st.photo) return;
  ph.innerHTML = '';
  const img = new Image();
  img.src = st.photo;
  img.alt = '';
  ph.append(img);
  $('#sbDropT').textContent = 'Change photo';
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name: st.name, photo: st.photo, consent: { agreed: true, notice: 'sheru-card-2026-12-16', at: new Date().toISOString() } }));
  } catch {
    // storage full or blocked: the checkout then asks for the name and photo again after payment
  }
}
// the blur is in the picture itself (not only CSS), so "Save image" never gives the clear card: drawn tiny, then
// stretched back up
async function soften(blob) {
  const src = URL.createObjectURL(blob);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = src;
    });
    const small = document.createElement('canvas');
    small.width = 120;
    small.height = 75;
    small.getContext('2d').drawImage(img, 0, 0, 120, 75);
    const out = document.createElement('canvas');
    out.width = 768;
    out.height = 480;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, 768, 480);
    return await new Promise((ok) => out.toBlob(ok, 'image/jpeg', 0.8));
  } finally {
    URL.revokeObjectURL(src);
  }
}
// their card, locked: blurred, with their name on top
async function lock() {
  const blob = await renderClubCard({ name: st.name, memberId: `SBC ${new Date().getFullYear()} ••••`, since: since(), photo: st.photo });
  if (st.url) URL.revokeObjectURL(st.url);
  st.url = URL.createObjectURL(await soften(blob));
  const img = $('#sbCard');
  img.src = st.url;
  img.alt = `Your Sheru Bhai Club Card for ${st.name}, locked until you order`;
  img.draggable = false;
  $('#sbSample').hidden = true;
  $('#sbLock').hidden = false;
  $('#sbLockName').textContent = st.name;
  $('#sbStage').classList.add('is-locked');
}

$('#sbName').value = st.name;
$('#sbName').addEventListener('input', () => err('#sbNameErr'));
$('#sbStepName').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#sbName').value.trim().replace(/\s+/g, ' ');
  if (v.length < 2) return err('#sbNameErr', 'Please enter the name for the card.'), $('#sbName').focus();
  if (!NAME_OK.test(v)) return err('#sbNameErr', 'Use letters only (no numbers or symbols).'), $('#sbName').focus();
  st.name = v;
  step('photo');
  $('#sbFile').focus({ preventScroll: true });
});

$('#sbFile').addEventListener('change', async () => {
  const f = $('#sbFile').files?.[0];
  $('#sbFile').value = '';
  if (!f) return;
  err('#sbPhotoErr');
  try {
    st.photo = await cardPhoto(f);
    showPhoto();
  } catch (e) {
    err('#sbPhotoErr', e.message);
  }
});
$('#sbAgree').addEventListener('change', () => {
  if (!$('#sbAgree').checked) return;
  $('.sb-dp-check').classList.remove('is-bad');
  err('#sbPhotoErr');
});
$('#sbBack').addEventListener('click', () => {
  step('name');
  $('#sbName').focus();
});

$('#sbStepPhoto').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!st.photo) return err('#sbPhotoErr', 'Please add a photo for your card.');
  if (!$('#sbAgree').checked) {
    $('.sb-dp-check').classList.add('is-bad');
    return err('#sbPhotoErr', 'Please tick the consent box to continue.');
  }
  const btn = $('#sbMake');
  btn.disabled = true;
  btn.classList.add('is-loading');
  $('#sbMakeT').textContent = 'Creating your card…';
  try {
    await lock();
    save();
    step('ready');
    if (matchMedia('(max-width: 899.98px)').matches) $('#sbStage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#sbOrder').focus({ preventScroll: true });
  } catch (e2) {
    err('#sbPhotoErr', e2.message || 'That photo could not be used. Please try another one.');
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-loading');
    $('#sbMakeT').textContent = 'Create my card';
  }
});

$('#sbEdit').addEventListener('click', () => {
  step('name');
  $('#sbName').focus();
});

// back from the checkout (or a second visit): their card is already made
if (st.name && st.photo) {
  showPhoto();
  $('#sbAgree').checked = true; // they agreed when they made it
  lock().then(() => step('ready')).catch(() => step('name'));
}
