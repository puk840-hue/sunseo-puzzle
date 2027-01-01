// 그림: 조각 친구와 첫 화면 풍경
const PAL = { red: ['#ff7d6b', '#d94f3f'], yellow: ['#ffd23f', '#dba20c'], green: ['#5fd6a2', '#2fa476'], blue: ['#5db8ff', '#2b86d1'], white: ['#ffffff', '#c3d3e6'] };

// 얼굴과 팔다리가 있는 퍼즐 조각. mood: smile | cheer
function pal(letter, color, mood = 'smile') {
  const [face, side] = PAL[color], ink = '#23375b', up = mood === 'cheer';
  return `<g stroke-linecap="round" fill="none" stroke="${ink}" stroke-width="5">
      <path d="M34 92V108H27M66 92V108H73"/>
      <path d="${up ? 'M10 52Q-6 40-5 22M90 52Q106 40 105 22' : 'M10 56Q-3 62-5 74M90 56Q103 62 105 74'}"/></g>
    <rect x="7" y="10" width="86" height="86" rx="18" fill="${side}"/><rect x="7" y="4" width="86" height="84" rx="18" fill="${face}"/>
    <g fill="${ink}"><circle cx="36" cy="25" r="4.5"/><circle cx="64" cy="25" r="4.5"/></g>
    <circle cx="37.500" cy="23.500" r="1.500" fill="#fff"/><circle cx="65.500" cy="23.500" r="1.500" fill="#fff"/>
    <g fill="#ff5d7a" opacity=".45"><ellipse cx="25" cy="33" rx="6" ry="4"/><ellipse cx="75" cy="33" rx="6" ry="4"/></g>
    ${up ? `<path d="M42 30H58Q57 41 50 41T42 30Z" fill="${ink}"/>` : `<path d="M43 31Q50 38 57 31" fill="none" stroke="${ink}" stroke-width="3.500" stroke-linecap="round"/>`}
    <text x="50" y="78" text-anchor="middle" font-size="42" fill="${ink}" font-family="Jua, sans-serif">${letter}</text>`;
}
const palSvg = (letter, color, mood, cls = 'pal') => `<svg class="${cls}" viewBox="-12 0 124 114" aria-hidden="true">${pal(letter, color, mood)}</svg>`;

const cloud = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M10 40a17 17 0 0 1 4-33 24 24 0 0 1 44-2 19 19 0 0 1 24 18 9 9 0 0 1 0 17Z" fill="#fff"/>`;

// 글자 조각들이 차례로 줄을 서고, 맨 뒤에 빈칸이 하나 있다
function scene(word) {
  const colors = ['red', 'yellow', 'green', 'blue'], ys = [119, 110, 107, 109, 112, 118];
  let x = 4;
  const friends = [...word].map((c, i) => {
    if (c === ' ') { x += 10; return ''; }
    const k = Math.round((x - 4) / 54), at = x; x += 54;
    return `<g transform="translate(${at} ${ys[k % 6]}) scale(.56)"><g class="hop" style="--i:${k}">${pal(c, colors[k % 4], k % 2 ? 'cheer' : 'smile')}</g></g>`;
  }).join('');
  return `<svg viewBox="0 0 400 232" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <circle cx="276" cy="52" r="34" fill="#fff6c9" opacity=".8"/><circle cx="276" cy="52" r="24" fill="#ffd23f"/>
    ${cloud(22, 20, .9)}${cloud(150, 14, .65)}${cloud(292, 58, .5)}
    <path d="M-1600 190H-400Q-60 120 90 168T400 150T800 190H2000V240H-1600Z" fill="var(--hill)"/>
    <path d="M-1600 200H-400Q-100 190 60 192Q210 172 400 190T800 200H2000V240H-1600Z" fill="var(--ground)"/>
    ${friends}
    <rect x="${x + 4}" y="124" width="46" height="46" rx="11" fill="#ffffff55" stroke="#23375b" stroke-width="3" stroke-dasharray="7 7"/>
  </svg>`;
}

const mini = (x, y, t, f, e) => `<g transform="translate(${x} ${y})"><rect y="3" width="26" height="26" rx="6" fill="${e}"/><rect width="26" height="26" rx="6" fill="${f}"/><text x="13" y="20" text-anchor="middle" font-size="18" fill="#23375b" font-family="Jua, sans-serif">${t}</text></g>`;
const PICS = {
  numbers: `<svg class="pic" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#b8692b"/>${mini(4, 4, 1, '#fff', '#c3d3e6')}${mini(34, 4, 2, '#fff', '#c3d3e6')}${mini(4, 33, 3, '#fff', '#c3d3e6')}</svg>`,
  learn: `<svg class="pic" viewBox="0 0 64 64" aria-hidden="true"><path d="M4 14Q18 8 32 16Q46 8 60 14V54Q46 48 32 56Q18 48 4 54Z" fill="#23375b"/><path d="M8 15Q20 11 31 18V51Q20 45 8 49Z" fill="#fff"/><path d="M56 15Q44 11 33 18V51Q44 45 56 49Z" fill="#dcecff"/><g stroke="#ff7d6b" stroke-width="3.500" stroke-linecap="round"><path d="M14 24L25 27M14 32L25 35M14 40L25 43"/></g><path d="M44 21l3.300 6.500 7 1-5 5 1.200 7-6.500-3.300-6.300 3.300 1.200-7-5-5 7-1Z" fill="#ffd23f"/></svg>`,
  custom: `<svg class="pic" viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="8" width="44" height="50" rx="7" fill="#fff"/><g stroke="#9db4cf" stroke-width="4" stroke-linecap="round"><path d="M15 21H40M15 32H33M15 43H27"/></g><g transform="translate(-4 4) rotate(40 46 36)"><rect x="40" y="6" width="12" height="38" fill="#ffd23f"/><rect x="40" y="2" width="12" height="8" rx="3" fill="#ff7d6b"/><path d="M40 44H52L46 56Z" fill="#ffe7c2"/><path d="M43.500 51H48.500L46 56Z" fill="#23375b"/></g></svg>`,
};
// 과목 표시: 글자와 색
const BADGE = { 국어: ['가', 'red'], 영어: ['A', 'blue'], 제2외국어: ['あ', 'yellow'], 구구단: ['×', 'green'], '수학과 정보': ['π', 'yellow'], 한국사: ['왕', 'red'], 세계사: ['세', 'blue'], '사회와 생활': ['집', 'green'],
  '과학 · 우주와 지구': ['별', 'blue'], '과학 · 생물': ['잎', 'green'], '과학 · 물리와 화학': ['O', 'red'], '음악과 미술': ['솔', 'yellow'], 체육: ['공', 'blue'] };
const badge = g => { const [t, c] = BADGE[g] || ['?', 'white']; return `<i class="badge" style="background:${PAL[c][0]};box-shadow:0 3px 0 ${PAL[c][1]}" aria-hidden="true">${t}</i>`; };
const confetti = () => `<div class="confetti" aria-hidden="true">${Array.from({ length: 26 }, (_, i) =>
  `<i style="left:${(i * 37) % 100}%;background:${PAL[['red', 'yellow', 'green', 'blue'][i % 4]][0]};animation-delay:${(i * 7 % 10) / 12}s;--r:${i * 47}deg"></i>`).join('')}</div>`;
