// The converter includes a large video library, so load it in the background and let the page respond straight away.
let converter;
const loadConverter = () => converter ??= import('./convert.js?v=a4b8ccb710').catch(e => { converter = null; throw e; });
loadConverter().catch(() => {});

const $ = id => document.getElementById(id);
const DRIVE = 'PEARL';
const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const ios = /iPhone|iPad/.test(navigator.userAgent) || (phone && /Mac/.test(navigator.userAgent));
const canPickFolder = !phone && 'showDirectoryPicker' in window;
const SAMPLES = ['balloons', 'puppy', 'lake', 'snow'].map(n => `img/${n}.jpg`);
let items = [], run = 0, lock = null, problems = [];

/* ---------- words that depend on the device ---------- */
const HOW = phone
  ? ['Plug the Pearl into this phone', 'Tap <b>Save to Pearl</b>, then <b>Save to Files</b>', `Choose <b>${DRIVE}</b>, then tap <b>Save</b>`]
  : canPickFolder
  ? ['Plug the Pearl into this computer', `Click <b>Save to Pearl</b> and choose <b>${DRIVE}</b> in the sidebar`, 'If asked, allow this page to save there']
  : ['Plug the Pearl into this computer', 'Click <b>Save to Pearl</b> to put the files in Downloads', `Drag them onto <b>${DRIVE}</b> in Finder. Chrome can do this step for you`];
$('how').innerHTML = HOW.map(t => `<li><span>${t}</span></li>`).join('');
$('remove').textContent = phone
  ? `Plug the Pearl into this phone and open the Files app. Tap Browse, then ${DRIVE}. Press and hold the photo or video, then tap Delete. The long file names are on purpose, so go by the picture. Then tap Browse, open Recently Deleted, and delete it there too if it’s listed. If the Pearl still shows it, start fresh.`
  : `Plug in the Pearl and open ${DRIVE} in Finder. Move the photo or video to the Trash. If Finder offers to delete it right away, click Delete. If not, empty the Trash before you unplug, or the Pearl will keep showing it.`;

// Setting up erases the card, which fixes a wrong format and clears hidden leftovers in one go. Pages can't do this themselves.
const SETUP = ios
  ? ['Plug the Pearl into this phone and open the <b>Files</b> app',
     'Tap <b>Browse</b>. Press and hold the Pearl’s card, which may be called NO NAME, then tap <b>Erase</b>',
     `Name it <b>${DRIVE}</b>, choose <b>MS-DOS (FAT)</b>, then tap <b>Erase</b>`,
     'When it’s finished, come back here']
  : !phone && /Mac/.test(navigator.userAgent)
  ? ['Plug in the Pearl and open <b>Disk Utility</b>',
     'Choose <b>View</b>, then <b>Show All Devices</b>. Select <b>media-player</b> and click <b>Erase</b>',
     `Name it <b>${DRIVE}</b>. Choose <b>MS-DOS (FAT)</b> and <b>Master Boot Record</b>, then click <b>Erase</b>`,
     'When it’s finished, come back here']
  : null;
if (SETUP) {
  $('setup-lead').innerHTML = 'Only needed once. This <b>erases everything</b> on its card.';
  $('setup-steps').innerHTML = SETUP.map(t => `<li><span>${t}</span></li>`).join('');
  $('setup-open').hidden = false;
  $('setup-open').onclick = () => { note(''); show('setup', 'Set up a new Pearl'); };
}

/* ---------- the ball ---------- */
function look(src, { mine = false, video = null } = {}) {
  const make = (tag, url, cls) => {
    const el = document.createElement(tag);
    if (tag === 'video') { el.muted = el.loop = el.autoplay = el.playsInline = true; el.setAttribute('playsinline', ''); }
    el.className = cls; el.src = url; return el;
  };
  for (const [box, el] of [[$('view'), make(video ? 'video' : 'img', video ?? src, mine ? 'mine' : '')], [$('glow'), make('img', src, mine ? 'mine' : '')]]) {
    const old = [...box.children];
    box.append(el);
    let shown = false;
    const reveal = () => {
      if (shown) return; shown = true;
      el.getBoundingClientRect(); el.classList.add('on');          // start the fade from fully clear
      for (const o of old) { o.classList.remove('on'); setTimeout(() => o.remove(), 1200); }
    };
    el.addEventListener(video && box.id === 'view' ? 'loadeddata' : 'load', reveal, { once: true });
    // Low Power Mode blocks autoplay; show the still picture instead of a play button that does nothing.
    if (el.tagName === 'VIDEO') el.play().catch(() => { if (el.isConnected && box.lastElementChild === el) look(src, { mine }); });
    setTimeout(reveal, 1500);
  }
}
let sample = 0;
look(SAMPLES[0]);
setInterval(() => {
  if (document.body.dataset.step !== 'start' || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  look(SAMPLES[sample = (sample + 1) % SAMPLES.length]);
}, 5000);

/* ---------- steps ---------- */
function show(step, title) {
  document.body.dataset.step = step;
  $('title').textContent = title;
  $('title').focus({ preventScroll: true });
  scrollTo(0, 0);
}
const progress = p => $('arc').style.strokeDasharray = `${Math.max(.01, p * 100)} 100`;
function note(text, list = [], action) {
  const n = $('note'); n.replaceChildren(); n.hidden = !text;
  if (!text) return;
  n.append(text);
  if (list.length) {
    const u = document.createElement('ul');
    for (const t of list) { const l = document.createElement('li'); l.textContent = t; u.append(l); }
    n.append(u);
  }
  if (action) { const b = document.createElement('button'); b.textContent = action[0]; b.onclick = action[1]; n.append(' ', b); }
}
function restart() {
  run++; forget(); note(''); progress(0);
  show('start', 'Your photos and videos, inside the\u00a0Pearl');
  look(SAMPLES[sample]);
}
function forget() { for (const i of items) { URL.revokeObjectURL(i.thumbUrl); URL.revokeObjectURL(i.url); } items = []; }

/* ---------- prepare ---------- */
// Short, unique names such as P1224K7F.JPG (type, month, day, running code), so the Pearl never sees a long or repeated one.
let code = Math.floor(Math.random() * 40000);
function nameFor(ext) {
  const d = new Date(), two = n => String(n).padStart(2, '0');
  return (ext === 'MP4' ? 'V' : 'P') + two(d.getMonth() + 1) + two(d.getDate()) + (code++ % 46656).toString(36).toUpperCase().padStart(3, '0') + '.' + ext;
}
// iPhones add a hidden "._" twin beside every file they save, and the Pearl shows "this picture cannot be played" for it.
// A 254-character name leaves no room for the twin's name, so it can't be made. (Tested: the Pearl plays names this long.)
const longName = n => ios ? n.replace('.', '_'.repeat(254 - n.length) + '.') : n;
let closed = 0;                                          // times the save window has closed without saving
// If a save fails, the long names could be why, so the next try uses the short ones.
function useShortNames() {
  for (const it of items) it.file = new File([it.file], it.file.name.replace(/_+\./, '.'), { type: it.file.type });
  ready();
}
const isVideo = f => f.type.startsWith('video/') || /\.(mov|mp4|m4v|avi|mkv|webm)$/i.test(f.name);

async function prepare(files) {
  const me = ++run;
  forget(); problems = []; closed = 0; note(''); progress(0);
  show('work', 'Getting everything ready');
  $('doing').textContent = 'Keep this page open until it’s done.';
  let tools;
  try { tools = await loadConverter(); } catch (e) {
    console.error(e);
    if (me !== run) return;
    show('start', 'Check your connection'); look(SAMPLES[sample]);
    return note('The page didn’t finish loading. Connect to the internet, reload it, and try again.');
  }
  if (me !== run) return;
  const { convertPhoto, convertVideo, PlainError } = tools;
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  for (const [i, f] of files.entries()) {
    const step = p => { if (me === run) progress((i + p) / files.length); };
    $('doing').textContent = (files.length > 1 ? `${i + 1} of ${files.length}. ` : '') + 'Keep this page open until it’s done.';
    try {
      const r = isVideo(f) ? await convertVideo(f, step, () => me !== run) : await convertPhoto(f);
      if (me !== run) return;
      const file = new File([r.blob], longName(nameFor(r.ext)), { type: r.type });
      const it = { file, seconds: r.seconds, url: URL.createObjectURL(file), thumbUrl: URL.createObjectURL(r.thumb) };
      items.push(it); look(it.thumbUrl, { mine: true });
    } catch (e) {
      if (me !== run) return;
      console.error(f.name, e);
      problems.push(`${f.name}: ${e instanceof PlainError ? e.message : 'Something went wrong with this one.'}`);
    }
    step(1);
  }
  lock?.release().catch(() => {}); lock = null;
  if (items.length) ready(); else { show('start', 'That didn’t work'); look(SAMPLES[sample]); }
  if (problems.length) note(items.length ? 'Left out. Everything else is fine.' : 'Here’s what went wrong.', problems);
}

function ready(pick = items.at(-1)) {
  show('ready', items.length === 1 ? 'Ready to save' : `${items.length} ready to save`);
  const choose = it => {
    look(it.thumbUrl, { mine: true, video: it.seconds ? it.url : null });
    for (const b of $('items').querySelectorAll('.pic')) b.setAttribute('aria-pressed', b.dataset.name === it.file.name);
  };
  $('items').replaceChildren(...items.map((it, i) => {
    const box = document.createElement('div'), b = document.createElement('button'), x = document.createElement('button'), im = new Image();
    const what = `${it.seconds ? 'Video' : 'Photo'} ${i + 1}`;
    im.src = it.thumbUrl; im.alt = ''; b.className = 'pic'; b.dataset.name = it.file.name; b.append(im);
    b.setAttribute('aria-label', 'Preview ' + what);
    if (it.seconds) { const t = document.createElement('time'), s = Math.round(it.seconds); t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; b.append(t); }
    b.onclick = () => choose(it);
    x.className = 'drop'; x.setAttribute('aria-label', 'Leave out ' + what);
    x.onclick = () => { items = items.filter(o => o !== it); items.length ? ready() : restart(); };
    box.append(b, x); return box;
  }));
  choose(pick);
}

/* ---------- save ---------- */
async function save() {
  note('');
  const files = items.map(i => i.file);
  try {
    if (canPickFolder) return await saveToFolder(files);
    if (phone && navigator.canShare?.({ files })) { await navigator.share({ files }); return done(); }
    for (const it of items) {
      const a = document.createElement('a'); a.href = it.url; a.download = it.file.name; a.click();
      await new Promise(r => setTimeout(r, 400));
    }
    done();
  } catch (e) {
    if (e.name === 'AbortError') {                        // the save window closed; stay here and say so, rather than nothing
      if (ios && ++closed > 1) useShortNames();
      if (phone) note(`Didn’t save? Try again, and check that ${DRIVE} is the chosen place before you tap Save.`);
      return;
    }
    console.error(e);
    if (ios) useShortNames();
    note('That didn’t save. Check that the Pearl is plugged in, then try again.');
  }
}

async function saveToFolder(files, dir) {
  if (!dir) {
    const picked = await showDirectoryPicker({ mode: 'readwrite' });
    if (picked.name !== DRIVE) return note(`You chose “${picked.name}”, not ${DRIVE}. Try again and pick ${DRIVE}.`, [],
      ['Use it anyway', () => saveToFolder(files, picked).catch(e => { console.error(e); note('That didn’t save.'); })]);
    dir = picked;
  }
  note('');
  for (const f of files) {
    const h = await dir.getFileHandle(f.name, { create: true }), w = await h.createWritable();
    await w.write(f); await w.close();
    if ((await h.getFile()).size !== f.size) throw new Error('size mismatch ' + f.name);
  }
  await tidy(dir);
  const blocked = await blockTrash(dir);
  done();
  if (!blocked) note(`Deleted files may still play. To clear them, empty the Trash while the Pearl is plugged in. Then click the eject symbol next to ${DRIVE} in Finder before you unplug.`);
}

// The Pearl also plays whatever is in the card's hidden ".Trashes" folder, and can freeze on it. An empty file with that
// name stops the folder being made, so deleted files are really deleted. If the folder already exists, leave it alone.
async function blockTrash(dir) {
  try { await dir.getFileHandle('.Trashes', { create: true }); return true; }
  catch (e) { console.warn('blockTrash', e); return false; }
}

// Macs leave hidden "._" twins beside files, and the Pearl reports each as "this picture cannot be played".
// Only removes files that carry the Mac twin signature.
async function tidy(dir) {
  const twins = [];
  for await (const [name, h] of dir.entries()) {
    if (h.kind !== 'file' || !name.startsWith('._')) continue;
    try {
      const b = new DataView(await (await h.getFile()).slice(0, 4).arrayBuffer());
      if (b.byteLength === 4 && b.getUint32(0) === 0x00051607) twins.push(name);
    } catch {}
  }
  for (const n of twins) await dir.removeEntry(n).catch(e => console.warn('tidy', n, e));
}

function done() {
  show('done', 'Now give it a minute');
  if (!phone) note(`Before you unplug, click the eject symbol next to ${DRIVE} in Finder.`);
}

/* ---------- wiring ---------- */
for (const input of [$('pick'), $('pick-setup')]) {
  const picked = () => { const f = [...input.files]; input.value = ''; if (f.length) prepare(f); };
  input.onchange = picked;
  picked();                                              // in case something was chosen before this script ran
}
$('save').onclick = save;
$('stop').onclick = restart;
$('again').onclick = () => { note(''); ios ? useShortNames() : ready(); };
document.querySelectorAll('[data-restart]').forEach(b => b.onclick = restart);
$('help-open').onclick = () => $('help').showModal();
$('help-close').onclick = () => $('help').close();
$('help').onclick = e => { if (e.target === $('help')) $('help').close(); };
window.pearl = { prepare, saveToFolder, done, get items() { return items; }, get problems() { return problems; } };
