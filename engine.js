// 퍼즐 규칙. cells[i]는 i번째 칸에 있는 조각 번호이고, 빈칸은 -1
const Engine = {
  MIN: 2, MAX: 10,

  // 항목 수에 맞는 판: 빈칸이 적고 정사각형에 가까운 것
  boardFor(n) {
    let best = null;
    for (let a = this.MIN; a <= this.MAX; a++) for (let b = a; b <= this.MAX; b++) {
      const blanks = a * b - n;
      if (blanks < 1) continue;
      const score = blanks + (b / a - 1) * 1.2;
      if (!best || score < best.score) best = { short: a, long: b, blanks, score };
    }
    return best;
  },

  solved(cells, labels) {
    return labels.every((l, i) => cells[i] >= 0 && labels[cells[i]] === l);
  },

  // 짝순열로 섞으면 빈칸이 하나여도 항상 풀 수 있다
  shuffle(cols, rows, labels, rnd = Math.random) {
    const n = labels.length, size = cols * rows;
    for (let tries = 0; tries < 200; tries++) {
      const p = labels.map((_, i) => i);
      let odd = false;
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        if (i !== j) { [p[i], p[j]] = [p[j], p[i]]; odd = !odd; }
      }
      if (odd) [p[0], p[1]] = [p[1], p[0]];
      let cells = p.concat(Array(size - n).fill(-1));
      for (let k = 0; k < size * 4; k++) {
        const dir = ['L', 'R', 'U', 'D'][Math.floor(rnd() * 4)];
        const blanks = cells.flatMap((c, i) => c < 0 ? [i] : []);
        const from = this.neighbor(blanks[Math.floor(rnd() * blanks.length)], dir, cols, rows);
        const m = from >= 0 && cells[from] >= 0 && this.slide(cells, from, cols, rows);
        if (m) cells = m.cells;
      }
      if (!this.solved(cells, labels)) return cells;
    }
    return null; // 모든 항목이 같은 경우
  },

  neighbor(i, dir, cols, rows) {
    const x = i % cols, y = Math.floor(i / cols);
    if (dir === 'L') return x > 0 ? i - 1 : -1;
    if (dir === 'R') return x < cols - 1 ? i + 1 : -1;
    if (dir === 'U') return y > 0 ? i - cols : -1;
    return y < rows - 1 ? i + cols : -1;
  },

  // i번 칸의 조각을 가장 가까운 빈칸 쪽으로 민다. 사이의 조각도 함께 움직인다
  slide(cells, i, cols, rows, only) {
    if (cells[i] < 0) return null;
    let best = null;
    for (const dir of only ? [only] : ['L', 'R', 'U', 'D']) {
      const path = [i];
      let j = i;
      while ((j = this.neighbor(j, dir, cols, rows)) >= 0) {
        path.push(j);
        if (cells[j] < 0) { if (!best || path.length < best.length) best = path; break; }
      }
    }
    if (!best) return null;
    const next = cells.slice();
    for (let k = best.length - 1; k > 0; k--) next[best[k]] = cells[best[k - 1]];
    next[i] = -1;
    return { cells: next, moved: best.length - 1, blank: i };
  },

  // 점수: 시간이 짧고 이동이 적을수록 높다. 판이 크고 단계가 높으면 더 높고, 힌트 1번마다 10% 줄어든다(최대 50%)
  score({ n, cols, rows, time, moves, hints, mode }) {
    const par = n * (cols + rows), quick = par * 0.8;
    const base = n * 100 * (par / (par + moves) + quick / (quick + time));
    return Math.round(base * ({ challenge: 1.5, master: 2 }[mode] || 1) * Math.max(0.5, 1 - hints * 0.1));
  },

  parse(text, how = 'auto') {
    let parts;
    if (how === 'line') parts = text.split(/\r?\n/);
    else if (how === 'space') parts = text.split(/\s+/);
    else if (how === 'char') parts = Array.from(text.replace(/[\s,，、]/g, ''));
    else parts = text.split(/[,，、;\t\r\n]+/);
    return parts.map(s => s.trim()).filter(Boolean).map(s => {
      const k = how === 'char' ? -1 : s.indexOf('=');
      return k > 0 ? { t: s.slice(0, k).trim(), n: s.slice(k + 1).trim() } : { t: s, n: '' };
    });
  },

  // 긴 목록을 10개 이하로 고르게 나눈다
  split(items) {
    if (items.length < 16) return [];
    const k = Math.ceil(items.length / 10), out = [];
    let at = 0;
    for (let i = 0; i < k; i++) {
      const size = Math.ceil((items.length - at) / (k - i));
      out.push({ from: at + 1, to: at + size, items: items.slice(at, at + size) });
      at += size;
    }
    return out;
  },
};
if (typeof module !== 'undefined') module.exports = Engine;
