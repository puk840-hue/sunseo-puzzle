const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dlg = $('#dlg');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// 아이폰 앱 안에서는 진동, 알림, 공유, 저장을 앱에 맡긴다. 웹에서는 null
const native = window.webkit?.messageHandlers?.app ?? null;
const tell = (type, data = {}) => native?.postMessage({ type, ...data });
const HOME = 'https://puk840-hue.github.io/sunseo-puzzle/';
const store = {
  get(k, d) { try { return JSON.parse((native ? window.SAVED?.[k] : localStorage.getItem('seq:' + k)) ?? null) ?? d; } catch { return d; } },
  set(k, v) {
    const s = JSON.stringify(v);
    if (native) { (window.SAVED ||= {})[k] = s; return tell('save', { key: k, value: s }); }
    try { localStorage.setItem('seq:' + k, s); } catch { /* 저장 공간 없음 */ }
  },
};
const MODES = {
  practice: { name: '연습', desc: '조각에 순서 번호가 보여요' },
  challenge: { name: '도전', desc: '번호 없이 시작하고, 막히면 숫자나 힌트를 봐요' },
  master: { name: '마스터', desc: '힌트 없이 기록에 도전해요' },
};
let best = store.get('best', {});
let custom = store.get('custom', []);
let game = store.get('game', null);
// 남는 칸을 채우는 하트 조각. 뒤에 빈 글자가 있어서 직접 적은 ♥와 섞이지 않는다
const HEART = '♥ ';
const face = t => t !== HEART ? `<span>${esc(t)}</span>`
  : '<span class="heart"><svg viewBox="0 0 24 22" role="img" aria-label="하트"><path d="M12 21C5 15.5 1 11.6 1 7.2 1 3.7 3.7 1 7 1c2 0 3.9 1 5 2.7C13.1 2 15 1 17 1c3.3 0 6 2.7 6 6.2 0 4.4-4 8.3-11 13.8z"/></svg></span>';
// 빈칸은 하나만 두고 남는 칸은 하트로 채운 뒤 섞는다. 완성하면 내용, 하트, 빈칸 순서가 된다
function deal(g) {
  const items = g.items.filter(i => i.t !== HEART);
  while (items.length < g.cols * g.rows - 1) items.push({ t: HEART, n: '' });
  return { base: 1, ...g, items, cells: Engine.shuffle(g.cols, g.rows, items.map(i => i.t)), moves: 0, time: 0, hints: 0, nums: g.mode === 'practice' };
}
if (game && game.cells.filter(c => c < 0).length > 1) game = deal(game);   // 빈칸이 여러 개이던 예전 판
let ranks = store.get('ranks', {}); // { 퍼즐: { title, list: [{ name, score, time, moves }] } }
let ticking = null;

// 이름, 하늘, 땅, 언덕, 버튼 옆면
const THEMES = { blue: ['하늘', '#bfe8ff', '#8ddb78', '#b3eaa0', '#86bcdc'], green: ['숲', '#d9f5c9', '#66c38a', '#96dcab', '#9cc98b'], plum: ['벚꽃', '#ffe0ea', '#f9a9c3', '#fcc6d7', '#e0a9ba'] };
const opt = { music: 'off', fx: 'off', buzz: true, remind: false, remindAt: '19:00', stats: true, right: true, theme: 'blue', name: '', ...store.get('opt', {}) };
if ('sound' in opt) { if (opt.sound) opt.fx = 'wood'; delete opt.sound; }   // 예전 효과음 켜기/끄기 설정
// 톱니바퀴 모양: 톱니 8개
const GEAR = Array.from({ length: 32 }, (_, i) => {
  const a = (i - 1.5) * Math.PI / 16, q = i % 4 < 2 ? 10.4 : 7.6;
  return `${i ? 'L' : 'M'}${(12 + q * Math.sin(a)).toFixed(1)} ${(12 - q * Math.cos(a)).toFixed(1)}`;
}).join('') + 'Z';
function applyOptions() {
  const [, sky, ground, hill, side] = THEMES[opt.theme] || THEMES.blue, st = document.documentElement.style;
  for (const [k, v] of Object.entries({ sky, ground, hill, side })) st.setProperty('--' + k, v);
  $('meta[name=theme-color]').content = sky;
  tell('color', { sky });
  document.body.classList.toggle('nostats', !opt.stats);
  Sound.setMusic(opt.music); Sound.setFx(opt.fx);
}
const sound = done => { Sound.fx(opt.fx, done); if (opt.buzz) tell('buzz', { done: !!done }); };

window.remindDenied = () => {
  opt.remind = false; store.set('opt', opt);
  if (location.hash === '#/settings') settings();
  show('<p>알림이 꺼져 있어요. 아이폰 설정 → 알림 → 차례차례 퍼즐에서 알림을 허용해 주세요.</p><button class="btn" data-close>확인</button>');
};

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const head = (title, back) => `<header class="top"><a class="back" href="${back}" aria-label="뒤로">←</a><h1>${esc(title)}</h1></header>`;

// 한 사람은 가장 높은 점수로 한 번만 나온다
function ranking(list) {
  const seen = new Set();
  return [...list].sort((x, y) => y.score - x.score || x.time - y.time).filter(e => !seen.has(e.name) && seen.add(e.name));
}
const num = n => n.toLocaleString('ko-KR');
const rankRows = (list, mine) => list.map((e, i) =>
  `<li class="${e === mine || e.name === mine ? 'me' : ''}"><b>${i + 1}</b><strong>${esc(e.name)}</strong><span>${num(e.score)}점${e.time === undefined ? '' : ` <small>${clock(e.time)} · ${e.moves}번</small>`}</span></li>`).join('');

// 퍼즐을 지우거나 내용을 바꾸면 그 퍼즐의 기록을 지운다
function forget(id) {
  for (const o of [best, ranks]) for (const k in o) if (k.split(/[:|]/)[0] === id) delete o[k];
  store.set('best', best); store.set('ranks', ranks);
}

function findSet(id) {
  const s = SETS.find(s => s.id === id);
  if (s) return { ...s, items: Engine.parse(s.items, 'line') };
  return custom.find(s => s.id === id);
}
const stars = key => Object.keys(MODES).map(m => best[`${key}|${m}`] ? '★' : '☆').join('');
const starLabel = key => `3단계 중 ${Object.keys(MODES).filter(m => best[`${key}|${m}`]).length}단계 완성`;

/* ---------- 화면 ---------- */
function home() {
  if (!store.get('seen', false) && !game && !Object.keys(best).length && !custom.length) {
    store.set('seen', true);
    return location.replace('#/tutorial'); // 처음 온 사람
  }
  const done = Object.keys(best).filter(k => k.startsWith('n-')).length;
  app.innerHTML = `<div class="home">
    <a class="back gear" href="#/settings" aria-label="설정"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="${GEAR}"/><circle cx="12" cy="12" r="3.2"/></svg></a>
    <h1 class="sr">차례차례 퍼즐</h1>
    <div class="logo">${scene('차례차례 퍼즐')}</div>
    <div class="page">
    ${game ? `<a class="card resume" href="#/play"><strong>이어하기</strong><span>${esc(game.title)} · ${clock(game.time)}</span></a>` : ''}
    <a class="card big c1" href="#/numbers">${PICS.numbers}<strong>숫자 퍼즐</strong><span>2x2부터 10x10까지 · ${done}/81 완성</span></a>
    <a class="card big c2" href="#/learn">${PICS.learn}<strong>순서 외우기</strong><span>한글, 행성, 조선 왕조 등 ${SETS.length}가지</span></a>
    <a class="card big c3" href="#/custom">${PICS.custom}<strong>나만의 퍼즐</strong><span>외울 내용을 붙여넣어 만들어요</span></a>
    <div class="row"><a class="btn plain" href="#/rank">순위</a><a class="btn plain" href="#/tutorial">게임 방법 배우기</a></div>
    </div></div>`;
}

function settings() {
  const sw = (k, name, desc) => `<label class="switch"><span><strong>${name}</strong><small>${desc}</small></span><input type="checkbox" role="switch" data-k="${k}" ${opt[k] ? 'checked' : ''}></label>`;
  const picks = (k, title, list) => `<fieldset><legend>${title}</legend><div class="picks">${[['off', { name: '끄기', desc: '소리가 나지 않아요' }], ...Object.entries(list)].map(([v, o]) =>
    `<label><input type="radio" name="${k}" value="${v}" ${opt[k] === v ? 'checked' : ''}><span><strong>${o.name}</strong><small>${o.desc}</small></span></label>`).join('')}</div></fieldset>`;
  app.innerHTML = `<div class="page">${head('설정', '#/')}
    ${picks('music', '배경음악', Sound.SONGS)}
    ${picks('fx', '효과음', Sound.FX)}
    <p class="tip">누르면 바로 들어볼 수 있어요. 소리가 안 나면 휴대폰이 무음인지 확인해 주세요.</p>
    ${native ? `<div class="panel">${sw('buzz', '진동', '조각을 밀 때와 완성할 때 살짝 울려요')}
      ${sw('remind', '복습 알림', '매일 정한 시간에 알려드려요')}
      <label class="switch" id="at" ${opt.remind ? '' : 'hidden'}><span><strong>알림 시간</strong></span><input type="time" data-k="remindAt" value="${esc(opt.remindAt)}"></label></div>` : ''}
    <div class="panel">${sw('stats', '시간과 이동 횟수', '끄면 게임 화면에서 숨겨요')}
    ${sw('right', '제자리 조각 표시', '맞는 자리에 온 조각을 노랗게 보여줘요')}</div>
    <fieldset><legend>배경색</legend><div class="themes">${Object.entries(THEMES).map(([k, t]) =>
      `<label style="background:linear-gradient(${t[1]} 55%, ${t[2]} 55%)"><input type="radio" name="theme" value="${k}" ${opt.theme === k ? 'checked' : ''}>${t[0]}</label>`).join('')}</div></fieldset>
    <a class="btn plain" href="#/tutorial">게임 방법 배우기</a>
    <button class="btn" id="wipe" ${Object.keys(best).length ? '' : 'disabled'}>기록 모두 지우기</button>
    <p class="tip">기록은 이 기기에만 저장돼요. 기록을 지워도 나만의 퍼즐은 남아 있어요.</p>
    <div class="row links"><a href="privacy.html">개인정보처리방침</a><a href="support.html">도움말과 문의</a></div></div>`;
  $('.page').onchange = e => {
    const i = e.target;
    if (i.name || i.type === 'time') opt[i.name || i.dataset.k] = i.value || '19:00'; else opt[i.dataset.k] = i.checked;
    if (/^remind/.test(i.dataset.k || '')) { $('#at').hidden = !opt.remind; tell('remind', { on: opt.remind, at: opt.remindAt }); }
    if (i.dataset.k === 'buzz' && opt.buzz) tell('buzz', { done: false });
    store.set('opt', opt); applyOptions();
  };
  // 이미 고른 효과음도 다시 누르면 들려준다
  $('.page').onclick = e => { if (e.target.name === 'fx') Sound.fx(e.target.value); };
  $('#wipe').onclick = () => ask('완성 표시, 최고 기록, 순위를 모두 지울까요? 되돌릴 수 없어요.', '지우기', () => {
    best = {}; ranks = {}; store.set('best', best); store.set('ranks', ranks); settings();
  });
}

function numbers() {
  const r = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  app.innerHTML = `<div class="page">${head('숫자 퍼즐', '#/')}
    <p class="lead">칸의 숫자는 그 판에서 가장 큰 수예요. 완성한 판은 노랗게 바뀌어요.</p>
    <div class="times"><span class="axis">세로＼가로</span>${r.map(c => `<span>${c}</span>`).join('')}
    ${r.map(y => `<span>${y}</span>` + r.map(x => {
      const b = best[`n-${x}x${y}`];
      return `<button data-x="${x}" data-y="${y}" class="${b ? 'done' : ''}" aria-label="가로 ${x}, 세로 ${y}${b ? ', 완성' : ''}">${x * y - 1}</button>`;
    }).join('')).join('')}</div></div>`;
  $('.times').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const x = +b.dataset.x, y = +b.dataset.y;
    start({ key: `n-${x}x${y}`, title: `숫자 퍼즐 ${x}x${y}`, mode: 'number', cols: x, rows: y, back: '#/numbers',
      items: Array.from({ length: x * y - 1 }, (_, i) => ({ t: String(i + 1), n: '' })) });
  };
}

const setCard = s => `<a class="card" href="#/set/${s.id}"><strong>${esc(s.title)}</strong>
  <span>${esc(s.desc || s.items.length + '개')}</span><em role="img" aria-label="${starLabel(s.id)}">${stars(s.id)}</em></a>`;

const LEVELS = { 초: '초등', 중: '중등', 고: '고등' };
function learn(level) {
  const list = SETS.filter(s => !LEVELS[level] || s.level === level);
  const groups = GROUPS.filter(g => list.some(s => s.group === g));
  const open = new Set(store.get('open', []));
  const tab = (k, name) => `<a href="#/learn${k ? '/' + k : ''}" ${(LEVELS[level] ? level : '') === k ? 'aria-current="page"' : ''}>${name}</a>`;
  app.innerHTML = `<div class="page">${head('순서 외우기', '#/')}
    <nav class="tabs" aria-label="학교급">${tab('', '전체')}${Object.entries(LEVELS).map(([k, v]) => tab(k, v)).join('')}</nav>
    <input id="find" type="search" aria-label="찾기" placeholder="찾기 (예: 조선, 행성, 음악)">
    <div class="bar"><span>모두 ${list.length}가지</span><button id="all"></button></div>
    ${groups.map(g => {
      const sets = list.filter(s => s.group === g), done = sets.filter(s => Object.keys(MODES).some(m => best[`${s.id}|${m}`])).length;
      return `<details class="group" data-g="${g}"><summary>${badge(g)}<strong>${g}</strong><span>${done ? `${done}/${sets.length} 완성` : `${sets.length}가지`}</span></summary>
        <div class="list">${sets.map(setCard).join('')}</div></details>`;
    }).join('')}
    <p class="lead" id="none" hidden>찾는 세트가 없어요. '나만의 퍼즐'에서 직접 만들 수 있어요.</p></div>`;
  const secs = [...app.querySelectorAll('.group')];
  const label = () => { $('#all').textContent = secs.every(d => d.open) ? '모두 접기' : '모두 펴기'; };
  const restore = () => { for (const d of secs) d.open = open.has(d.dataset.g); label(); };
  const save = () => {
    for (const d of secs) open[d.open ? 'add' : 'delete'](d.dataset.g);
    store.set('open', [...open]); label();
  };
  restore();
  for (const d of secs) d.firstElementChild.onclick = () => { if (!$('#find').value.trim()) setTimeout(save); };
  $('#all').onclick = () => { const to = !secs.every(d => d.open); for (const d of secs) d.open = to; save(); };
  // 찾는 동안에는 맞는 묶음을 펼쳐 보여주고, 지우면 원래대로 접는다
  $('#find').oninput = e => {
    const q = e.target.value.trim().toLowerCase();
    let any = false;
    for (const d of secs) {
      let hit = false;
      for (const c of d.querySelectorAll('.card')) {
        c.hidden = !(d.dataset.g + c.textContent).toLowerCase().includes(q);
        hit ||= !c.hidden;
      }
      d.hidden = !hit; any ||= hit;
      if (q) d.open = hit;
    }
    if (!q) restore();
    $('#none').hidden = any;
    $('.bar').hidden = !!q;
  };
}

function rankPage(key) {
  const keys = Object.keys(ranks), one = ranks[key], sum = {};
  for (const k of keys) for (const e of ranking(ranks[k].list)) sum[e.name] = (sum[e.name] || 0) + e.score;
  const total = Object.entries(sum).map(([name, score]) => ({ name, score })).sort((p, q) => q.score - p.score);
  app.innerHTML = `<div class="page">${head(one ? one.title : '순위', one ? '#/rank' : '#/')}
    ${!keys.length ? palSvg('?', 'yellow') + '<p class="lead">아직 기록이 없어요. 퍼즐을 완성하면 점수와 순위가 여기에 나와요.</p><a class="btn" href="#/numbers">숫자 퍼즐 하러 가기</a>'
      : one ? `<ol class="order ranks">${rankRows(ranking(one.list).slice(0, 20), opt.name)}</ol>`
      : `<h2>종합 순위 <small>퍼즐마다 가장 높은 점수를 더해요</small></h2><ol class="order ranks">${rankRows(total.slice(0, 20), opt.name)}</ol>
        <h2>퍼즐별 순위</h2><div class="list">${keys.map(k => { const top = ranking(ranks[k].list)[0];
          return `<a class="card" href="#/rank/${encodeURIComponent(k)}"><strong>${esc(ranks[k].title)}</strong><span>1위 ${esc(top.name)} · ${num(top.score)}점</span></a>`; }).join('')}</div>`}
    <p class="tip">이 기기에서 함께 한 사람끼리의 순위예요. 시간이 짧고 이동이 적을수록 점수가 높고, 큰 판과 어려운 단계일수록 더 많이 받아요. 숫자나 힌트를 보면 점수가 줄어요.</p></div>`;
}

function setPage(id, part) {
  const s = findSet(id);
  if (!s) return go('#/');
  const parts = Engine.split(s.items), p = parts[part];
  const items = p ? p.items : s.items, key = p ? `${id}:${part}` : id;
  const base = p ? p.from : 1, b = Engine.boardFor(items.length);
  const isCustom = custom.includes(s);
  app.innerHTML = `<div class="page">${head(s.title, isCustom ? '#/custom' : '#/learn')}
    ${parts.length ? `<nav class="tabs" aria-label="나눠서 외우기">${parts.map((q, i) =>
      `<a href="#/set/${id}/${i}" ${i === part ? 'aria-current="page"' : ''}>${q.from}~${q.to}</a>`).join('')}
      <a href="#/set/${id}" ${p ? '' : 'aria-current="page"'}>전체</a></nav>` : ''}
    <div class="modes">${Object.entries(MODES).map(([m, v]) => {
      const r = best[`${key}|${m}`];
      return `<button data-m="${m}"><strong>${v.name}</strong><span>${v.desc}</span><em>${r ? `★ ${clock(r.time)}` : '☆'}</em></button>`;
    }).join('')}</div>
    <h2>순서 보기 <small>${items.length}개 · ${b.short}x${b.long} 판${heartCount(b)}</small></h2>
    <ol class="order" start="${base}">${orderRows(items, base)}</ol>
    ${isCustom ? `<div class="row"><a class="btn plain" href="#/edit/${id}">고치기</a><button class="btn plain" id="del">삭제</button></div>` : ''}</div>`;
  $('.modes').onclick = e => {
    const m = e.target.closest('button')?.dataset.m; if (!m) return;
    const tall = innerHeight > innerWidth;
    start({ key: `${key}|${m}`, title: s.title + (p ? ` ${p.from}~${p.to}` : ''), mode: m, items, base,
      cols: tall ? b.short : b.long, rows: tall ? b.long : b.short, back: location.hash });
  };
  if (isCustom) $('#del').onclick = () => ask(`'${s.title}' 퍼즐을 삭제할까요?`, '삭제', () => {
    custom = custom.filter(c => c.id !== id); store.set('custom', custom);
    forget(id);
    if (game && game.key.split(/[:|]/)[0] === id) { game = null; store.set('game', null); }
    go('#/custom');
  });
}
const heartCount = b => b.blanks > 1 ? ` · 하트 ${b.blanks - 1}개` : '';
const orderRows = (items, base) => items.filter(i => i.t !== HEART).map((it, i) =>
  `<li><b>${base + i}</b><strong>${esc(it.t)}</strong><span>${esc(it.n)}</span></li>`).join('');

function customPage() {
  app.innerHTML = `<div class="page">${head('나만의 퍼즐', '#/')}
    <a class="btn" href="#/edit">새 퍼즐 만들기</a>
    ${custom.length ? `<div class="list">${custom.map(setCard).join('')}</div>`
      : palSvg('?', 'green') + '<p class="lead">아직 만든 퍼즐이 없어요. 외울 내용을 순서대로 붙여넣으면 알맞은 크기의 판을 만들어 드려요.</p>'}</div>`;
}

function edit(id) {
  const s = custom.find(c => c.id === id);
  app.innerHTML = `<form class="page">${head(s ? '퍼즐 고치기' : '새 퍼즐', s ? `#/set/${id}` : '#/custom')}
    <label>제목<input id="title" maxlength="30" placeholder="예: 고려 왕조" value="${esc(s?.title || '')}"></label>
    <label>외울 내용 (순서대로)<textarea id="text" rows="7" placeholder="봄, 여름, 가을, 겨울">${esc(s?.text || '')}</textarea></label>
    <label>나누는 방법<select id="how">
      <option value="auto">쉼표, 탭, 줄바꿈</option><option value="line">줄바꿈만</option>
      <option value="space">띄어쓰기</option><option value="char">한 글자씩</option></select></label>
    <p class="tip">설명을 붙이려면 <b>임진왜란=1592년</b>처럼 쓰세요. 설명은 조각에 나오지 않고 순서 보기에만 나와요.</p>
    <p id="info" role="status"></p><div id="chips"></div>
    <button class="btn" id="save">저장하기</button></form>`;
  $('#how').value = s?.how || 'auto';
  let items = [], ok = false;
  const update = () => {
    items = Engine.parse($('#text').value, $('#how').value);
    const n = items.length, long = items.find(i => i.t.length > 30);
    const same = n > 1 && items.every(i => i.t === items[0].t);
    ok = n >= 3 && n <= 99 && !long && !same;
    const b = ok && Engine.boardFor(n);
    $('#info').textContent = !n ? '' : n < 3 ? `지금 ${n}개예요. 3개 이상 넣어 주세요.`
      : n > 99 ? `지금 ${n}개예요. 99개까지 넣을 수 있으니 나눠서 만들어 주세요.`
      : long ? `'${long.t.slice(0, 12)}…' 항목이 길어요. 30자 이하로 줄여 주세요.`
      : same ? '모두 같은 내용이에요. 다른 내용을 넣어 주세요.'
      : `${n}개 · ${b.short}x${b.long} 판${heartCount(b)}${n >= 16 ? ' · 나눠서 외우기도 할 수 있어요' : ''}`;
    $('#chips').innerHTML = items.slice(0, 99).map((i, k) => `<span><b>${k + 1}</b>${esc(i.t)}</span>`).join('');
    $('#save').disabled = !ok;
  };
  $('form').oninput = update; update();
  $('form').onsubmit = e => {
    e.preventDefault(); if (!ok) return;
    const title = $('#title').value.trim() || `${items[0].t} 외 ${items.length - 1}개`;
    const changed = s && JSON.stringify(s.items) !== JSON.stringify(items);
    const next = { id: s?.id || 'c' + Date.now().toString(36), title, text: $('#text').value, how: $('#how').value, items };
    if (changed) { // 내용이 바뀌면 이전 기록은 의미가 없다
      forget(s.id);
    }
    custom = s ? custom.map(c => c === s ? next : c) : [next, ...custom];
    store.set('custom', custom);
    go(`#/set/${next.id}`);
  };
}

/* ---------- 게임 ---------- */
function start(g) {
  const begin = () => {
    game = deal(g);
    store.set('game', game); go('#/play');
  };
  if (game && game.moves > 0) ask(`하던 퍼즐(${game.title})을 그만두고 새로 시작할까요?`, '새로 시작', begin);
  else begin();
}

let tiles = [];
function play() {
  if (!game) return go('#/');
  const g = game, m = g.mode;
  app.innerHTML = `<div class="play">
    <header class="top"><a class="back" href="${g.back}" aria-label="뒤로">←</a><h1>${esc(g.title)}${MODES[m] ? ` <small>${MODES[m].name}</small>` : ''}</h1></header>
    <div class="stats"><span>시간 <b id="time"></b></span><span>이동 <b id="moves"></b></span></div>
    <div class="stage"><div class="tray"><div class="board" tabindex="0" role="group" aria-label="퍼즐 판. 방향키로 조각을 밀 수 있어요"></div></div></div>
    <div class="row tools">
      ${m === 'practice' || m === 'challenge' ? '<button class="btn plain" id="nums">숫자</button>' : ''}
      ${m !== 'master' ? '<button class="btn plain" id="hint" aria-pressed="false">힌트</button>' : ''}
      ${m === 'practice' || m === 'challenge' ? '<button class="btn plain" id="peek">순서 보기</button>' : ''}
      <button class="btn plain" id="again">다시 섞기</button></div></div>`;
  const board = $('.board');
  tiles = g.items.map((it, i) => {
    const d = document.createElement('button');
    d.type = 'button'; d.tabIndex = -1; d.className = 'tile'; d.dataset.i = i;
    d.innerHTML = `${face(it.t)}${m !== 'number' && it.t !== HEART ? `<small>${g.base + i}</small>` : ''}`;
    board.append(d); return d;
  });
  layout(); paint();
  requestAnimationFrame(() => board.classList.add('ready'));

  bindBoard(board, (i, dir) => move(g.cells.indexOf(i), dir));
  if ($('#hint')) $('#hint').onclick = () => answer(!$('.answer'));
  if ($('#nums')) $('#nums').onclick = () => {
    g.nums = !g.nums;
    if (g.nums && m === 'challenge') g.hints++;
    answer(false); paint(); store.set('game', g);
  };
  if ($('#peek')) $('#peek').onclick = () => {
    if (m === 'challenge') g.hints++;
    show(`<h2>순서 보기</h2><ol class="order">${orderRows(g.items, g.base)}</ol><button class="btn" data-close>퍼즐로 돌아가기</button>`);
  };
  $('#again').onclick = () => {
    const { key, title, mode, items, base, cols, rows, back } = g;
    start({ key, title, mode, items, base, cols, rows, back });
  };
  ticking = setInterval(() => {
    if (g.moves && !document.hidden && !dlg.open) { g.time++; $('#time').textContent = clock(g.time); if (g.time % 5 === 0) store.set('game', g); }
  }, 1000);
}

// 누르기와 밀기를 처리한다. 밀면 방향이 함께 전달된다
function bindBoard(board, onMove) {
  let down = null, swiped = false;
  board.onpointerdown = e => {
    if (down && !e.isPrimary) return;   // 둘째 손가락은 첫 손가락의 밀기를 방해하지 않는다
    const t = e.target.closest('.tile'); swiped = false;
    down = t && { id: e.pointerId, i: +t.dataset.i, x: e.clientX, y: e.clientY };
  };
  board.onpointermove = e => {
    if (!down || swiped || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
    swiped = true;
    onMove(down.i, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
  };
  board.onpointerup = board.onpointercancel = e => { if (down && e.pointerId === down.id) down = null; };
  board.onclick = e => {
    const t = e.target.closest('.tile');
    if (t && !swiped) onMove(+t.dataset.i);
    swiped = false;
  };
}

/* ---------- 튜토리얼 ---------- */
const NUM = ['1', '2', '3', '4', '5', '6', '7', '8'];
const LESSONS = [
  { title: '빈칸으로 밀기', text: '빈칸 옆에 있는 조각을 누르면 빈칸으로 움직여요. 빨간 8을 눌러 보세요.',
    done: '1부터 8까지 순서대로 놓였어요. 이렇게 순서를 맞추면 완성이에요.', labels: NUM, cells: [0, 1, 2, 3, 4, 5, 6, -1, 7], only: 7 },
  { title: '한 번에 여러 개', text: '빈칸과 같은 줄이면 멀리 있는 조각도 눌러도 돼요. 빨간 8을 눌러 보세요.',
    done: '7과 8이 함께 움직였어요. 큰 판에서 아주 편해요.', labels: NUM, cells: [0, 1, 2, 3, 4, 5, -1, 6, 7], only: 7 },
  { title: '하트는 맨 뒤로', text: '칸이 남으면 하트로 채워요. 하트는 맨 뒤에 놓아요. 빨간 하트를 누르거나 왼쪽으로 밀어 보세요.',
    done: '봄, 여름, 가을, 겨울 다음에 하트, 그다음이 빈칸이에요.', labels: ['봄', '여름', '가을', '겨울', HEART], cells: [0, 1, 2, 3, -1, 4], only: 4 },
  { title: '혼자 맞춰 보기', text: '이제 직접 해 보세요. 두 번만 움직이면 완성돼요. 제자리에 온 조각은 노랗게 바뀌어요.',
    done: '잘했어요! 이제 어떤 퍼즐이든 시작할 수 있어요.', labels: NUM, cells: [0, 1, 2, -1, 4, 5, 3, 6, 7] },
];
function tutorial(n = 0) {
  store.set('seen', true);
  const steps = `<p class="steps">${n + 1} / ${LESSONS.length + 1}</p>`;
  const L = LESSONS[n];
  if (!L) {
    app.innerHTML = `<div class="page">${head('게임 방법', '#/')}${steps}${palSvg('짱', 'yellow', 'cheer')}<h2>순서는 이렇게 외워요</h2>
      <ol class="order guide"><li><b>1</b><strong>연습</strong><span>번호를 보면서 순서를 익혀요</span></li>
      <li><b>2</b><strong>도전</strong><span>번호 없이 맞추고, 막히면 숫자나 힌트를 눌러요</span></li>
      <li><b>3</b><strong>마스터</strong><span>힌트 없이 기록에 도전해요</span></li></ol>
      <p class="lead"><b>숫자</b>를 누르면 조각마다 몇 번째인지 보여요.<br><b>힌트</b>를 누르면 완성된 모습이 판 위에 겹쳐 보여요.</p>
      <p class="lead">하던 퍼즐은 자동으로 저장돼서 언제든 이어서 할 수 있어요.</p>
      <div class="row"><a class="btn" href="#/set/planets">태양계 행성부터 시작</a><a class="btn plain" href="#/">처음 화면으로</a></div></div>`;
    return;
  }
  const cols = 3, rows = L.cells.length / 3, size = Math.min(104, Math.floor((Math.min(innerWidth, 640) - 60) / 3));
  let cells = L.cells.slice();
  app.innerHTML = `<div class="page">${head('게임 방법', '#/')}${steps}<h2>${L.title}</h2>
    <p class="lead say" role="status">${L.text}</p>
    <div class="tray lesson"><div class="board" style="--cw:${size}px;--ch:${size}px;width:${size * cols}px;height:${size * rows}px"></div></div>
    <div class="row"><button class="btn plain" id="reset">다시 해보기</button><button class="btn" id="next" disabled>다음</button></div>
    <a class="skip" href="#/">건너뛰기</a></div>`;
  const board = $('.board');
  const ts = L.labels.map((l, i) => {
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'tile'; d.dataset.i = i; d.innerHTML = face(l);
    d.style.cssText = `width:${size - 4}px;height:${size - 4}px;margin:2px;font-size:${fit(l, size, size)}px`;
    board.append(d); return d;
  });
  const draw = () => {
    const ok = Engine.solved(cells, L.labels);
    cells.forEach((c, p) => {
      if (c < 0) return;
      ts[c].style.transform = `translate(calc(var(--cw) * ${p % cols}), calc(var(--ch) * ${Math.floor(p / cols)}))`;
      ts[c].classList.toggle('right', c === p);
      ts[c].classList.toggle('hint', !ok && c === L.only);
    });
    $('#next').disabled = !ok;
    $('.say').textContent = ok ? L.done : L.text;
  };
  const act = (i, dir) => {
    if (Engine.solved(cells, L.labels) || (L.only !== undefined && i !== L.only)) return;
    const r = Engine.slide(cells, cells.indexOf(i), cols, rows, dir);
    if (r) { cells = r.cells; draw(); sound(Engine.solved(cells, L.labels)); }
  };
  bindBoard(board, act);
  board.onkeydown = e => {
    const dir = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' }[e.key], t = e.target.closest('.tile');
    if (dir && t) { e.preventDefault(); act(+t.dataset.i, dir); }
  };
  $('#reset').onclick = () => { cells = L.cells.slice(); draw(); };
  $('#next').onclick = () => go(`#/tutorial/${n + 1}`);
  draw();
  requestAnimationFrame(() => board.classList.add('ready'));
}

function layout() {
  const g = game, stage = $('.stage'); if (!stage || !g) return;
  const gap = Math.max(g.cols, g.rows) > 7 ? 2 : 4, pad = 28;
  const w = (stage.clientWidth - pad) / g.cols, h = (stage.clientHeight - pad) / g.rows, s = Math.min(w, h, 120);
  const num = g.mode === 'number';
  const cw = Math.floor(num ? s : Math.min(w, s * 1.5)), ch = Math.floor(num ? s : Math.min(h, s * 1.2));
  const board = $('.board');
  board.style.width = cw * g.cols + 'px'; board.style.height = ch * g.rows + 'px';
  board.style.setProperty('--cw', cw + 'px'); board.style.setProperty('--ch', ch + 'px');
  const same = num ? fit(String(g.items.length), cw, ch) : 0;
  tiles.forEach((t, i) => {
    t.style.width = cw - gap + 'px'; t.style.height = ch - gap + 'px'; t.style.margin = gap / 2 + 'px';
    t.style.fontSize = (same || fit(g.items[i].t, cw, ch)) + 'px';
  });
}
function fit(text, w, h) {
  const units = [...text].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 || (c >= 'ㄱ' && c <= 'ㅣ') ? 1 : 0.7), 0);
  let size = 0;
  for (let k = 1; k <= (units > 7 ? 4 : 1); k++)
    size = Math.max(size, Math.min((w * 0.8) / (units / k + (k > 1 ? 0.8 : 0)), (h * 0.74) / (k * 1.15), h * 0.5));
  return Math.max(8, Math.floor(size));
}

// 같은 글자 조각은 서로 바꿔 놓아도 되므로, 번호도 지금 놓인 자리에 맞춰 붙인다
function renumber(g) {
  const same = {};
  g.items.forEach((it, i) => (same[it.t] ||= []).push(i));
  for (const ids of Object.values(same)) {
    if (ids.length < 2) continue;
    const at = ids.map(i => g.cells.indexOf(i)), used = new Set(at.filter(p => ids.includes(p)));
    const rest = ids.filter(p => !used.has(p));
    ids.forEach((id, k) => {
      const s = $('small', tiles[id]);
      if (s) s.textContent = g.base + (used.has(at[k]) ? at[k] : rest.shift());
    });
  }
}

function paint() {
  if (game.mode !== 'number') renumber(game);
  const g = game, showRight = opt.right && (g.mode === 'number' || g.nums);
  $('.board').classList.toggle('nums', !!g.nums);
  $('#nums')?.setAttribute('aria-pressed', !!g.nums);
  g.cells.forEach((c, pos) => {
    if (c < 0) return;
    const t = tiles[c];
    t.style.transform = `translate(calc(var(--cw) * ${pos % g.cols}), calc(var(--ch) * ${Math.floor(pos / g.cols)}))`;
    t.classList.toggle('right', showRight && pos < g.items.length && g.items[c].t === g.items[pos].t);
  });
  $('#time').textContent = clock(g.time); $('#moves').textContent = g.moves;
}

function move(pos, dir) {
  const g = game; if (!g || pos < 0) return;
  answer(false);
  const r = Engine.slide(g.cells, pos, g.cols, g.rows, dir);
  if (!r) return;
  g.cells = r.cells; g.moves += r.moved;
  paint(); sound();
  if (Engine.solved(g.cells, g.items.map(i => i.t))) finish(); else store.set('game', g);
}

// 각 자리에 들어갈 정답을 판 위에 겹쳐 보여준다. 판이나 버튼을 다시 누르면 사라진다
function answer(on) {
  const g = game; if (!g) return;
  $('.answer')?.remove();
  $('#hint')?.setAttribute('aria-pressed', on);
  if (!on) return;
  g.hints++; store.set('game', g);
  const d = document.createElement('div');
  d.className = 'answer';
  d.style.gridTemplateColumns = `repeat(${g.cols},var(--cw))`;
  d.innerHTML = g.items.map((it, i) => {
    const c = g.cells[i], ok = c >= 0 && g.items[c].t === it.t;
    return `<div class="${ok ? 'ok' : ''}" style="font-size:${tiles[i].style.fontSize}">${face(it.t)}${g.mode !== 'number' && it.t !== HEART ? `<small>${g.base + i}</small>` : ''}</div>`;
  }).join('') + '<div class="empty">빈칸</div>';
  d.onpointerdown = e => e.stopPropagation();
  d.onclick = e => { e.stopPropagation(); answer(false); };
  $('.board').append(d);
  $('#live').textContent = '정답 순서: ' + g.items.map(i => i.t === HEART ? '하트' : i.t).join(', ');
}

function finish() {
  const g = game, old = best[g.key];
  clearInterval(ticking);
  game = null; store.set('game', null);
  const record = !old || g.time < old.time;
  best[g.key] = { time: record ? g.time : old.time, moves: old ? Math.min(old.moves, g.moves) : g.moves };
  store.set('best', best);
  const full = g.title + (MODES[g.mode] ? ` · ${MODES[g.mode].name}` : '');
  const entry = { name: opt.name || '나', time: g.time, moves: g.moves,
    score: Engine.score({ n: g.items.length, cols: g.cols, rows: g.rows, time: g.time, moves: g.moves, hints: g.hints, mode: g.mode }) };
  const table = ranks[g.key] ||= { title: full, list: [] };
  table.title = full;
  table.list.push(entry);
  store.set('ranks', ranks);
  const board = $('.board');
  board.classList.add('won');
  document.querySelectorAll('.tools button').forEach(b => { b.disabled = true; });   // 완성 창이 뜰 때까지 누르지 못하게
  sound(true);
  tiles.forEach((t, i) => { t.style.setProperty('--d', i * Math.min(40, 900 / tiles.length) + 'ms'); });
  const names = Object.keys(MODES), next = names[names.indexOf(g.mode) + 1];
  setTimeout(() => {
    if (!board.isConnected) return;   // 그사이 다른 화면으로 갔다
    show(`${confetti()}<div class="hero">${palSvg('짱', ['red', 'yellow', 'green', 'blue'][g.items.length % 4], 'cheer')}<h2>완성!</h2></div>
      <p class="score"><b>${num(entry.score)}</b>점</p>
      <p class="result"><span>시간 <b>${clock(g.time)}</b></span><span>이동 <b>${g.moves}</b></span>${g.mode !== 'master' ? `<span>힌트 <b>${g.hints}</b></span>` : ''}</p>
      <p class="tip">${!old ? '처음으로 완성했어요.' : record ? '최고 기록이에요!' : `최고 기록은 ${clock(old.time)}이에요.`}</p>
      <label>내 별명<input id="nick" maxlength="10" autocomplete="off" placeholder="순위에 나올 이름" value="${esc(opt.name)}"></label>
      <ol class="order ranks" id="table"></ol>
      <div class="row">${g.mode !== 'number' && next ? `<button class="btn" data-next>${MODES[next].name} 단계 하기</button>` : ''}
      <button class="btn ${g.mode !== 'number' && next ? 'plain' : ''}" data-re>한 번 더</button><button class="btn plain" data-list>목록으로</button></div>
      <button class="btn plain" data-share>친구에게 도전장 보내기</button>
      ${g.mode !== 'number' ? `<details><summary>순서 다시 보기</summary><ol class="order">${orderRows(g.items, g.base)}</ol></details>` : ''}`, true);
    const table5 = () => {
      const all = ranking(table.list), at = all.findIndex(e => e.name === entry.name);
      $('#table').innerHTML = rankRows(all.slice(0, 5), entry.name) + (at > 4 ? `<li class="me"><b>${at + 1}</b><strong>${esc(entry.name)}</strong><span>${num(all[at].score)}점</span></li>` : '');
    };
    table5();
    $('#nick').oninput = e => {
      opt.name = e.target.value.trim(); entry.name = opt.name || '나';
      store.set('opt', opt); store.set('ranks', ranks); table5();
    };
    $('[data-share]', dlg).onclick = async e => {
      // 나만의 퍼즐은 다른 기기에 없으므로 첫 화면 주소를 보낸다
      const shared = g.mode === 'number' || !custom.some(c => c.id === g.key.split(/[:|]/)[0]);
      const url = (native ? HOME : location.href.split('#')[0]) + (shared ? g.back : '');
      const text = `차례차례 퍼즐 '${full}'에서 ${num(entry.score)}점! (${clock(g.time)}, ${g.moves}번 이동) 내 기록을 넘어 봐!`;
      try {
        if (native) tell('share', { text, url });
        else if (navigator.share) await navigator.share({ text, url });
        else { await navigator.clipboard.writeText(`${text}\n${url}`); e.target.textContent = '복사했어요'; }
      } catch (err) { if (err.name !== 'AbortError') e.target.textContent = '공유할 수 없어요'; }
    };
    const { title, items, base, cols, rows, back } = g;
    const again = (mode, key) => { dlg.close(); start({ key, title, mode, items, base, cols, rows, back }); };
    $('[data-re]', dlg).onclick = () => again(g.mode, g.key);
    $('[data-list]', dlg).onclick = () => { dlg.close(); go(back); };
    if ($('[data-next]', dlg)) $('[data-next]', dlg).onclick = () => again(next, g.key.split('|')[0] + '|' + next);
  }, 1300);
}

/* ---------- 공통 ---------- */
function show(html, stay) {
  dlg.innerHTML = html; dlg.dataset.stay = stay ? '1' : '';
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function ask(text, yes, fn) {
  show(`<p>${esc(text)}</p><div class="row"><button class="btn plain" data-close>취소</button><button class="btn" data-yes>${yes}</button></div>`);
  $('[data-yes]', dlg).onclick = () => { dlg.close(); fn(); };
}
dlg.onclick = e => { if (e.target.closest('[data-close]') || (e.target === dlg && !dlg.dataset.stay)) dlg.close(); };
dlg.oncancel = e => { if (dlg.dataset.stay) e.preventDefault(); };

addEventListener('keydown', e => {
  const dir = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' }[e.key];
  if (!dir || !game || dlg.open || location.hash !== '#/play' || !$('.play')) return;
  e.preventDefault();
  const from = Engine.neighbor(game.cells.indexOf(-1), { L: 'R', R: 'L', U: 'D', D: 'U' }[dir], game.cols, game.rows);
  if (from >= 0) move(from, dir);
});
addEventListener('resize', layout);

function route() {
  clearInterval(ticking);
  document.body.dataset.page = location.hash.split('/')[1] || 'home';
  if (game) store.set('game', game);
  if (dlg.open) dlg.close();
  const [, page, a, b] = location.hash.split('/');
  ({ numbers, settings, learn: () => learn(a && decodeURIComponent(a)), rank: () => rankPage(a && decodeURIComponent(a)), custom: customPage, play, tutorial: () => tutorial(+a || 0), edit: () => edit(a),
    set: () => setPage(a, b === undefined ? -1 : +b) }[page] || home)();
  scrollTo(0, 0);
}
applyOptions();
addEventListener('hashchange', route);
addEventListener('pagehide', () => game && store.set('game', game));
route();
// 켜 둔 채로 두어도 새 버전이 나오면 스스로 바뀐다. 하던 판은 저장되고, 글을 쓰거나 창이 떠 있을 때는 기다린다
let stale = false;
function renew() { if (stale && !dlg.open && !/^#\/edit/.test(location.hash) && !$('.won')) { stale = false; location.reload(); } }
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const sw = navigator.serviceWorker, had = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (had) { stale = true; renew(); } });
  addEventListener('hashchange', renew);
  dlg.addEventListener('close', renew);
  sw.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); })).catch(() => {});
}
