// MatBoss call-proof hero dashboard (buildless). Every value from the server is inserted as text, never as HTML.
'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
let state = { status: null, tab: 'pending', offset: 0 };
let pollTimer = null;

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

async function api(path, opts = {}) {
  const res = await fetch('/api/matboss' + path, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || data.message || (data.error && data.error.message) || `HTTP ${res.status}`);
  return data;
}

const when = (iso) => (iso ? new Date(iso).toLocaleString() : '—');
const secs = (n) => (n || n === 0 ? `${Number(n).toFixed(1)} s` : '');

function dl(rows) {
  return h('dl', {}, rows.filter(Boolean).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

function flash(where, text, isError) {
  where.replaceChildren(h('p', { class: isError ? 'error' : 'okay' }, text));
}

// --- status ---------------------------------------------------------------------------------------------------

async function loadStatus() {
  const s = await api('/status');
  state.status = s;
  renderPills(s);
  renderGoogle(s.google);
  renderSheet(s.sheet);
  renderCalls(s);
  renderPublish(s);
  for (const b of document.querySelectorAll('#tabs button')) {
    const n = (s.picks || {})[b.dataset.status] || 0;
    b.textContent = `${b.dataset.status[0].toUpperCase()}${b.dataset.status.slice(1)} (${n})`;
  }
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => loadStatus().catch(() => {}), s.running ? 4000 : 20000);
}

function renderPills(s) {
  const pill = (text, cls) => h('span', { class: `pill ${cls}` }, text);
  $('#pills').replaceChildren(
    pill(s.google.connected ? `Google: ${s.google.email || 'connected'}` : 'Google: not connected', s.google.connected ? 'ok' : 'bad'),
    pill(s.sheet ? `Sheets: ${(s.sheet.workbooks || []).length} · ${s.sheet.rows} rows` : 'Sheets: none', s.sheet ? 'ok' : 'warn'),
    s.auto_publish && s.auto_publish.enabled ? pill('Auto-publish on', 'warn') : null,
    pill(s.config.r2_ready ? 'R2: ready' : 'R2: no token', s.config.r2_ready ? 'ok' : 'bad'),
    pill(s.config.deepgram_ready ? 'Deepgram: ready' : 'Deepgram: no key', s.config.deepgram_ready ? 'ok' : 'bad'),
    pill(`Ollama: ${s.config.ollama_model}`, 'ok'),
    s.running ? pill('Scanning…', 'warn') : null,
  );
}

function renderGoogle(g) {
  const box = $('#google');
  const kids = [];
  if (!g.client_configured) {
    kids.push(h('p', { class: 'error' }, 'No Google OAuth client is configured on the server. Put MATBOSS_GOOGLE_CLIENT_ID and MATBOSS_GOOGLE_CLIENT_SECRET in /etc/rumble-intelligence/matboss.env.'));
  }
  kids.push(dl([
    ['Status', g.connected ? `Connected as ${g.email || 'unknown'}` : 'Not connected'],
    g.connected ? ['Since', when(g.connected_at)] : null,
    g.connected ? ['Sheets access', g.sheets_scope ? 'read-only, granted' : 'NOT granted: connect again and tick the Sheets box'] : null,
    g.connected ? ['Spreadsheet list', g.drive_scope ? 'granted (names only)' : 'not granted yet: press "Connect again" to pick spreadsheets from a list'] : null,
    ['Redirect URI', h('code', {}, g.redirect_uri)],
  ]));
  kids.push(h('div', { class: 'row' },
    h('a', { class: 'button', href: '/matboss/google/connect' }, g.connected ? 'Connect again' : 'Connect Google'),
    g.connected ? h('button', { class: 'ghost', onclick: async () => {
      if (!confirm('Disconnect Google? The scan keeps working; the sheet just stops refreshing.')) return;
      await api('/google/disconnect', { method: 'POST' });
      loadStatus();
    } }, 'Disconnect') : null,
  ));
  kids.push(h('p', { class: 'note' }, 'Sign in with the MatBoss Google account that owns "U.S. Conquest". Only read access is requested: spreadsheets, and the names of your Drive files for the spreadsheet list.'));
  box.replaceChildren(...kids);
}

// The spreadsheet picker: every spreadsheet the connected account can open, the likely ones first.
const WANTED = /u\.?s\.? conquest|official uk/i;
let sheetFiles = null;
async function loadSheetPicker(force = false) {
  const select = $('#sheet-pick');
  if (sheetFiles && !force) return fillSheetPicker();
  select.replaceChildren(h('option', { value: '' }, 'Loading your spreadsheets…'));
  try {
    sheetFiles = (await api('/sheet/available')).files;
    $('#sheet-msg').replaceChildren();
  } catch (err) {
    sheetFiles = null;
    select.replaceChildren(h('option', { value: '' }, 'Spreadsheet list unavailable (see below)'));
    flash($('#sheet-msg'), err.message, true);
    return;
  }
  fillSheetPicker();
}
function fillSheetPicker() {
  const select = $('#sheet-pick');
  const free = sheetFiles.filter((f) => !f.linked);
  const first = free.filter((f) => WANTED.test(f.name));
  const rest = free.filter((f) => !WANTED.test(f.name));
  const opt = (f) => h('option', { value: f.id }, `${f.name} · ${f.country}${f.owner ? ` · ${f.owner}` : ''} · changed ${when(f.modified)}`);
  select.replaceChildren(
    h('option', { value: '' }, free.length ? `Choose a spreadsheet (${free.length})` : 'Every spreadsheet is already added'),
    first.length ? h('optgroup', { label: 'Prospect spreadsheets' }, first.map(opt)) : null,
    rest.length ? h('optgroup', { label: 'All spreadsheets' }, rest.map(opt)) : null,
  );
  if (first.length) select.value = first[0].id;
}

function renderSheet(sh) {
  const box = $('#sheet');
  const books = (sh && sh.workbooks) || [];
  if (!books.length) {
    box.replaceChildren(h('p', { class: 'note' }, 'Choose "U.S. Conquest", add it, then "The Official UK". Every tab is read (all 50 states); the school of every pick is then the row carrying the number dialed (looked up from the Twilio call of the recording).'));
    return;
  }
  const rows = books.map((b) => h('tr', {},
    h('td', {}, h('a', { href: b.url, target: '_blank', rel: 'noopener', class: 'ghost-link' }, b.title || b.id)),
    h('td', {}, b.country), h('td', {}, String(b.rows)), h('td', {}, String(b.with_phone)), h('td', {}, String(b.with_call_time)),
    h('td', {}, h('button', { class: 'ghost', onclick: async (ev) => {
      if (!confirm(`Stop reading "${b.title}"?`)) return;
      ev.currentTarget.disabled = true;
      try { await api('/sheet/unlink', { method: 'POST', body: { id: b.id } }); await loadStatus(); }
      catch (err) { flash($('#sheet-msg'), err.message, true); }
    } }, 'Remove'))));
  const tabs = books.flatMap((b) => (b.tab_info || []).map((t) => h('tr', {},
    h('td', {}, `${b.title} › ${t.tab}`), h('td', {}, t.header_row ? `row ${t.header_row}` : 'no header found'),
    h('td', {}, String(t.rows)), h('td', {}, String(t.with_phone)), h('td', {}, String(t.with_call_time)),
    h('td', {}, Object.entries(t.columns || {}).map(([k, v]) => `${k} → ${v}`).join(' · ')))));
  box.replaceChildren(
    h('table', {}, h('tr', {}, ['Spreadsheet', 'Country', 'Rows', 'Phone', 'Call time', ''].map((x) => h('th', {}, x))), rows),
    h('p', { class: 'note' }, `${sh.rows} school rows in all · read ${when(sh.synced_at)}`),
    h('details', {}, h('summary', {}, 'How each tab was read'),
      h('table', {}, h('tr', {}, ['Tab', 'Header', 'Rows', 'Phone', 'Call time', 'Columns'].map((x) => h('th', {}, x))), tabs)),
  );
}

function renderCalls(s) {
  const c = s.calls || {};
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const rs = s.run_state || {};
  const lr = s.last_run;
  const kids = [dl([
    ['Calls found', String(total)],
    ['Waiting', String(c.new || 0)],
    ['Scanned', String(c.scanned || 0)],
    ['Skipped', `${c.skipped || 0} (short, one-sided, voicemail, robots)`],
    ['Failed', String(c.failed || 0)],
    ['Bucket', h('code', {}, s.config.source_bucket)],
  ])];
  if (rs.running) {
    const pct = rs.total ? Math.round((rs.done / rs.total) * 100) : 0;
    kids.push(h('div', { class: 'progress' }, h('i', { style: `width:${pct}%` })),
      h('p', { class: 'note' }, `Scanning call ${rs.done + 1} of ${rs.total || '?'}…`));
  }
  if (lr) {
    kids.push(h('p', { class: 'note' },
      `Last run ${when(lr.finished)}: ${lr.processed} processed, ${lr.picks} new pairs, ${lr.skipped} skipped, ${lr.failed} failed (${lr.seconds} s).`));
    if ((lr.errors || []).length) kids.push(h('details', {}, h('summary', {}, 'Errors'), h('pre', { class: 'error' }, lr.errors.join('\n'))));
  }
  kids.push(h('p', { class: 'note' }, 'The server checks R2 for new calls every 15 minutes by itself.'));
  $('#calls').replaceChildren(...kids);
}

function renderPublish(s) {
  const lp = s.last_publish;
  const err = s.last_publish_error;
  const approved = (s.picks || {}).approved || 0;
  $('#manifest-link').href = `${s.config.public_base}/manifest.json`;
  $('#publish').replaceChildren(
    h('p', { class: 'note' }, 'Approving a pair puts it live within a minute; rejecting a live pair takes it down. The site reads the newest list on every visit, so nothing has to be rendered or deployed.'),
    dl([
      ['Live pairs', lp ? String(lp.pairs) : '0'],
      ['Approved', String(approved)],
      ['Last update', lp ? `${when(lp.at)}: ${lp.uploaded} clips uploaded, ${lp.removed} removed` : 'never'],
      lp ? ['Storage Box', lp.storagebox && lp.storagebox.status === 'saved' ? `copied to ${lp.storagebox.dir}/` : `${(lp.storagebox || {}).status}: ${(lp.storagebox || {}).error || ''}`] : null,
      ['Served from', h('code', {}, s.config.public_base)],
    ]),
    err ? h('p', { class: 'error' }, `Last publish failed ${when(err.at)}: ${err.error}`) : null,
  );
  const auto = s.auto_publish || { enabled: false, min_score: 9 };
  const score = h('input', { type: 'number', min: 6, max: 10, value: auto.min_score });
  const box = h('input', { type: 'checkbox', checked: auto.enabled });
  const save = async () => {
    await api('/auto-publish', { method: 'POST', body: { enabled: box.checked, min_score: Number(score.value) || 9 } });
    loadStatus();
  };
  box.addEventListener('change', save);
  score.addEventListener('change', save);
  $('#auto').replaceChildren(
    h('label', {}, box, ' Auto-publish without review: picks scoring ', score, ' or more, only when the school is certain (dialed number, or name heard and call time logged agree)'),
  );
}

// --- queue ----------------------------------------------------------------------------------------------------

async function loadQueue(append = false) {
  if (!append) state.offset = 0;
  const data = await api(`/picks?status=${state.tab}&limit=20&offset=${state.offset}`);
  const box = $('#queue');
  if (!append) box.replaceChildren();
  if (!data.picks.length && !append) {
    box.append(h('p', { class: 'note' }, state.tab === 'pending' ? 'Nothing waiting. New pairs appear here after each scan.' : 'None.'));
  }
  for (const p of data.picks) box.append(renderPick(p));
  state.offset += data.picks.length;
  $('#more').hidden = data.picks.length < 20;
}

function calledLine(at) {
  if (!at) return null;
  const from = at.source === 'sheet' ? 'time logged in the sheet' : 'from the recording (no matching time in the sheet)';
  return h('div', { class: 'called' }, `On the site: ${at.weekday} ${at.part} · ${at.time} ${at.zone} · ${at.date}`,
    h('span', { class: 'ev' }, ` (${from})`));
}

function schoolBlock(sch, at) {
  if (!sch || !sch.chosen) {
    return [h('span', { class: 'error' }, sch && sch.note
      ? `${sch.note} No school is guessed: search the sheet below if you know it.`
      : 'No school chosen: pick one below or search the sheet.')];
  }
  const c = sch.chosen;
  const how = sch.chosen_by === 'phone' ? 'matched by the number dialed'
    : sch.chosen_by === 'reviewer' ? 'chosen by you' : `${sch.confidence || 'no'} confidence`;
  return [
    h('span', { class: 'name' }, c.name || '(no name)'),
    h('span', { class: `conf ${sch.chosen_by === 'reviewer' || sch.chosen_by === 'phone' ? 'high' : sch.confidence || 'none'}` }, how),
    sch.replaced ? h('div', { class: 'ev' }, `Replaces your choice "${sch.replaced}": the number dialed belongs to this row.`) : null,
    sch.note ? h('div', { class: 'ev' }, sch.note) : null,
    h('div', {}, [c.phone, c.address].filter(Boolean).join(' · ')),
    calledLine(at),
    h('div', { class: 'ev' }, `${c.workbook ? c.workbook + ' › ' : ''}${c.tab} row ${c.row}`),
  ].filter(Boolean);
}

// --- captions: the words as the site will time them -------------------------------------------------------------

function renderCaptions(side, clip) {
  const cap = clip.captions || { words: [], estimated: [], offset_ms: 0 };
  const est = new Set(cap.estimated || []);
  const audio = $('audio', side);
  const off = (cap.offset_ms || 0) / 1000;
  const chips = (cap.words || []).map(([start, , word], i) => {
    const at = Math.max(0, start + off);
    return h('span', { class: `w${est.has(i) ? ' est' : ''}`, title: est.has(i) ? 'Timed by estimate (word changed or added)' : 'Timed from the recording',
      onclick: () => { document.querySelectorAll('audio').forEach((a) => a !== audio && a.pause()); audio.currentTime = Math.max(0, at - 0.15); audio.play(); } },
      word, h('small', {}, at.toFixed(2)));
  });
  $('.cap', side).replaceChildren(...chips);
  $('.off', side).textContent = `${cap.offset_ms > 0 ? '+' : ''}${cap.offset_ms || 0} ms`;
  // Where the times come from: measured on this clip's audio (forced alignment) or Deepgram's estimate.
  const note = $('.capnote', side);
  const measured = cap.timing === 'measured';
  note.replaceChildren(
    h('span', { class: measured ? 'ok' : 'warn', title: measured ? 'Each word fitted to the audio of this clip by a speech model' : 'Waiting for the next scan to measure them on the audio' },
      measured ? 'timed on the audio' : 'timed by Deepgram (not yet measured)'),
    est.size ? ` · ${est.size} of ${chips.length} edited words placed by estimate (dotted)` : ` · ${chips.length} words`,
    (clip.deleted || []).length ? ` · ${clip.deleted.length} deleted word${clip.deleted.length > 1 ? 's' : ''} cut from the audio` : '',
  );
  side._caption = { starts: (cap.words || []).map(([s]) => s + off), chips };
}

function followCaptions(side) {
  const audio = $('audio', side);
  let raf = 0;
  const paint = () => {
    const c = side._caption;
    if (c) {
      const t = audio.currentTime;
      let now = -1;
      for (let i = 0; i < c.starts.length && c.starts[i] <= t; i++) now = i;
      c.chips.forEach((chip, i) => { chip.classList.toggle('now', i === now); chip.classList.toggle('done', i < now); });
    }
    if (!audio.paused && !audio.ended) raf = requestAnimationFrame(paint);
  };
  audio.addEventListener('play', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });
  audio.addEventListener('pause', paint);
  audio.addEventListener('seeked', paint);
  audio.addEventListener('ended', () => { cancelAnimationFrame(raf); side._caption && side._caption.chips.forEach((c) => c.classList.remove('now', 'done')); });
}

function renderPick(p) {
  const el = $('#pick-tpl').content.firstElementChild.cloneNode(true);
  $('.score', el).textContent = p.score;
  $('.theme', el).textContent = p.theme || 'moment';
  const call = p.call || {};
  $('.meta', el).textContent = `called ${when(call.recorded_at || call.uploaded)} · ${secs(call.duration)} call`;
  $('.why', el).textContent = p.why || '';
  for (const role of ['question', 'answer']) {
    const side = $(role === 'question' ? '.q' : '.a', el);
    $('audio', side).src = p[role].url;
    $('.dur', side).textContent = `· ${secs(p[role].duration)}`;
    $('textarea', side).value = p[role].text;
    renderCaptions(side, p[role]);
    followCaptions(side);
    side.querySelectorAll('.nudge').forEach((b) => b.addEventListener('click', async () => {
      const cur = (p[role].captions || {}).offset_ms || 0;
      const to = cur + Number(b.dataset.d);
      try {
        const updated = await api(`/picks/${encodeURIComponent(p.id)}`, { method: 'POST', body: { action: 'edit', [`${role}_offset_ms`]: to } });
        p[role] = { ...p[role], ...updated[role], url: p[role].url };
        renderCaptions(side, p[role]);
      } catch (err) { alert(err.message); }
    }));
  }
  const school = p.school || {};
  $('.chosen', el).replaceChildren(...schoolBlock(school, p.called_at));
  const choose = async (ref) => {
    const updated = await api(`/picks/${encodeURIComponent(p.id)}`, { method: 'POST', body: { action: 'edit', school_ref: ref } });
    p.school = updated.school;
    p.called_at = updated.called_at;
    $('.chosen', el).replaceChildren(...schoolBlock(updated.school, updated.called_at));
  };
  const option = (row, evidence) => h('label', {},
    h('input', { type: 'radio', name: `s-${p.id}`, checked: school.chosen && school.chosen.ref === row.ref, onchange: () => choose(row.ref) }),
    ` ${row.name || '(no name)'} — ${[row.phone, row.address].filter(Boolean).join(' · ')}`,
    evidence ? h('div', { class: 'ev' }, evidence) : null);
  $('.cands', el).replaceChildren(...(school.candidates || []).map((c) => option(c.school, (c.evidence || []).join('; '))));
  let timer = null;
  $('.find input', el).addEventListener('input', (ev) => {
    clearTimeout(timer);
    const q = ev.target.value.trim();
    timer = setTimeout(async () => {
      if (q.length < 2) { $('.results', el).replaceChildren(); return; }
      const rows = await api(`/schools?q=${encodeURIComponent(q)}`);
      $('.results', el).replaceChildren(...(rows.length ? rows.map((r) => option(r)) : [h('p', { class: 'note' }, 'No row matches.')]));
    }, 250);
  });

  const [qa, aa] = el.querySelectorAll('audio');
  $('.play', el).addEventListener('click', () => {
    document.querySelectorAll('audio').forEach((a) => a.pause());
    qa.currentTime = 0; aa.currentTime = 0;
    qa.onended = () => setTimeout(() => aa.play(), 250);
    qa.play();
  });
  const texts = () => ({ question_text: $('.q textarea', el).value, answer_text: $('.a textarea', el).value });
  const act = async (action, btn) => {
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = action === 'edit' ? 'Saving… (cutting the audio if words were removed)' : label;
    try {
      const updated = await api(`/picks/${encodeURIComponent(p.id)}`, { method: 'POST', body: { action, ...texts() } });
      if (action === 'edit') {
        for (const role of ['question', 'answer']) {
          const side = $(role === 'question' ? '.q' : '.a', el);
          p[role] = { ...p[role], ...updated[role] };
          if ((updated.recut || []).includes(role)) {
            $('audio', side).src = p[role].url;       // the new cut
            $('.dur', side).textContent = `· ${secs(p[role].duration)}`;
          }
          renderCaptions(side, p[role]);
        }
        btn.textContent = (updated.recut || []).length ? 'Saved: audio cut to match the caption' : 'Saved: captions re-timed';
        setTimeout(() => { btn.textContent = 'Save captions'; btn.disabled = false; }, 1800);
        return;
      }
      el.remove();
      loadStatus();
    } catch (err) {
      alert(err.message);
      btn.textContent = label;
      btn.disabled = false;
    }
  };
  $('.save', el).addEventListener('click', (e) => act('edit', e.currentTarget));
  $('.approve', el).addEventListener('click', (e) => act('approve', e.currentTarget));
  $('.reject', el).addEventListener('click', (e) => act('reject', e.currentTarget));
  $('.reset', el).addEventListener('click', (e) => act('reset', e.currentTarget));
  $('.approve', el).hidden = p.status === 'approved';
  $('.reject', el).hidden = p.status === 'rejected';
  $('.reset', el).hidden = p.status === 'pending';
  return el;
}

// --- wiring ---------------------------------------------------------------------------------------------------

$('#sheet-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const id = $('#sheet-pick').value;
  if (!id) return;
  const btn = ev.submitter; btn.disabled = true;
  const label = btn.textContent; btn.textContent = 'Reading every tab…';
  try {
    const r = await api('/sheet', { method: 'POST', body: { link: id } });
    await loadStatus(); await loadSheetPicker(true); loadQueue();
    if (r.schools) flash($('#sheet-msg'), `Read. ${r.schools.by_phone} of ${r.schools.rematched} picks matched by the number dialed.`);
  }
  catch (err) { flash($('#sheet-msg'), err.message, true); }
  finally { btn.disabled = false; btn.textContent = label; }
});
$('#sheet-link-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const btn = ev.submitter; btn.disabled = true;
  try { await api('/sheet', { method: 'POST', body: { link: $('#sheet-link').value } }); $('#sheet-link').value = ''; await loadStatus(); await loadSheetPicker(true); loadQueue(); }
  catch (err) { flash($('#sheet-msg'), err.message, true); }
  finally { btn.disabled = false; }
});
$('#sheet-sync').addEventListener('click', async (ev) => {
  ev.currentTarget.disabled = true;
  try {
    const r = await api('/sheet/sync', { method: 'POST' });
    await loadStatus(); loadQueue();
    if (r.schools) flash($('#sheet-msg'), `Read again. ${r.schools.by_phone} of ${r.schools.rematched} picks matched by the number dialed.`);
  }
  catch (err) { flash($('#sheet-msg'), err.message, true); }
  finally { ev.target.disabled = false; }
});
$('#scan-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const r = await api('/scan', { method: 'POST', body: { limit: Number($('#scan-limit').value) || 30 } });
  if (!r.started) alert(r.reason);
  loadStatus();
});
$('#publish-btn').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Publishing…';
  try { await api('/publish', { method: 'POST' }); await loadStatus(); }
  catch (err) { alert(err.message); }
  finally { btn.disabled = false; btn.textContent = 'Publish again now'; }
});
$('#tabs').addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  state.tab = b.dataset.status;
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
  loadQueue();
});
$('#more').addEventListener('click', () => loadQueue(true));

if (new URLSearchParams(location.search).get('google') === 'connected') history.replaceState(null, '', '/matboss');
loadStatus().catch((err) => flash($('#google'), err.message, true));
loadQueue().catch((err) => flash($('#queue'), err.message, true));
loadSheetPicker();
