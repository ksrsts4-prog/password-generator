'use strict';

const CHARSETS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  number: '0123456789',
  symbol: '!@#$%^&*()-_=+[]{};:,.<>?/~',
};

const STRENGTH_LEVELS = [
  { label: 'খুব দুর্বল', color: '#ff4d6d' },
  { label: 'দুর্বল', color: '#ff7a45' },
  { label: 'মাঝারি', color: '#ffb020' },
  { label: 'শক্তিশালী', color: '#2ee6a8' },
  { label: 'খুব শক্তিশালী', color: '#00d4ff' },
];

const COMMON_PASSWORDS = [
  'password', '123456', '12345678', 'qwerty', 'abc123', '111111', '123123',
  'admin', 'letmein', 'welcome', 'monkey', 'dragon', 'iloveyou', 'password1',
];

const $ = (id) => document.getElementById(id);

const els = {
  output: $('passwordOutput'),
  copyBtn: $('copyBtn'),
  regenBtn: $('regenBtn'),
  generateBtn: $('generateBtn'),
  lengthRange: $('lengthRange'),
  lengthValue: $('lengthValue'),
  optUpper: $('optUpper'),
  optLower: $('optLower'),
  optNumber: $('optNumber'),
  optSymbol: $('optSymbol'),
  gauge: $('gaugeCanvas'),
  score: $('strengthScore'),
  strengthText: $('strengthText'),
  statEntropy: $('statEntropy'),
  statCrack: $('statCrack'),
  statCharset: $('statCharset'),
  graph: $('graphCanvas'),
  testInput: $('testInput'),
};

/* ---------------- Password generation ---------------- */

function randomInt(max) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

function getSelectedSets() {
  const sets = [];
  if (els.optUpper.checked) sets.push(CHARSETS.upper);
  if (els.optLower.checked) sets.push(CHARSETS.lower);
  if (els.optNumber.checked) sets.push(CHARSETS.number);
  if (els.optSymbol.checked) sets.push(CHARSETS.symbol);
  return sets;
}

function generatePassword() {
  const sets = getSelectedSets();
  if (sets.length === 0) sets.push(CHARSETS.lower + CHARSETS.number);
  const all = sets.join('');
  const length = Number(els.lengthRange.value);

  const chars = sets.map((set) => set[randomInt(set.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/* ---------------- Strength analysis ---------------- */

function analyzePassword(pw) {
  if (!pw) return { score: -1, entropy: 0, charsetSize: 0, crackTime: '—' };

  let charsetSize = 0;
  if (/[a-z]/.test(pw)) charsetSize += 26;
  if (/[A-Z]/.test(pw)) charsetSize += 26;
  if (/[0-9]/.test(pw)) charsetSize += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) charsetSize += 33;
  charsetSize = Math.max(charsetSize, 1);

  let entropy = pw.length * Math.log2(charsetSize);

  const lower = pw.toLowerCase();
  if (COMMON_PASSWORDS.includes(lower)) entropy = Math.min(entropy, 10);
  if (/^(.)\1+$/.test(pw)) entropy = Math.min(entropy, 4);
  if (/(.)\1{2,}/.test(pw)) entropy *= 0.7;
  if (/(\w+)\1+/.test(lower)) entropy *= 0.6;
  if (/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/.test(lower)) entropy *= 0.6;
  if (/^(19|20)\d{2}/.test(pw)) entropy *= 0.8;
  if (/^\d+$/.test(pw)) entropy *= 0.5;
  entropy = Math.max(0, entropy);

  let score;
  if (entropy < 28) score = 0;
  else if (entropy < 36) score = 1;
  else if (entropy < 60) score = 2;
  else if (entropy < 100) score = 3;
  else score = 4;

  return { score, entropy, charsetSize, crackTime: estimateCrackTime(entropy) };
}

function estimateCrackTime(entropy) {
  const guessesPerSecond = 1e10;
  const seconds = Math.pow(2, entropy - 1) / guessesPerSecond;
  if (!isFinite(seconds)) return 'শতাব্দীরও বেশি';
  if (seconds / (365.25 * 24 * 3600) >= 100) return 'শতাব্দীরও বেশি';
  const units = [
    [' বছর', 365.25 * 24 * 3600 * 1000],
    [' দিন', 24 * 3600 * 1000],
    [' ঘণ্টা', 3600 * 1000],
    [' মিনিট', 60 * 1000],
  ];
  let ms = seconds * 1000;
  if (ms < 1000) return 'এখনই!';
  for (const [name, size] of units) {
    if (ms >= size) {
      const val = ms / size;
      return (val >= 100 ? Math.round(val) : val.toFixed(1)) + name;
    }
  }
  return '১ সেকেন্ড';
}

/* ---------------- Gauge (animated arc) ---------------- */

const gaugeState = { current: 0, target: 0 };

function drawGauge() {
  const canvas = els.gauge;
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 14;

  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * 2.25);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.stroke();

  const ratio = gaugeState.current / 4;
  if (ratio > 0) {
    const level = STRENGTH_LEVELS[Math.min(4, Math.round(gaugeState.current))];
    const start = Math.PI * 0.75;
    const end = start + ratio * Math.PI * 1.5;
    const gradient = ctx.createLinearGradient(0, size, size, 0);
    gradient.addColorStop(0, level.color);
    gradient.addColorStop(1, '#ffffff');
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, end);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  gaugeState.current += (gaugeState.target - gaugeState.current) * 0.12;
  if (Math.abs(gaugeState.target - gaugeState.current) > 0.001) {
    requestAnimationFrame(drawGauge);
  }
}

function animateGaugeTo(value) {
  gaugeState.target = value;
  requestAnimationFrame(drawGauge);
}

/* ---------------- Live history graph ---------------- */

const history = [];
const MAX_POINTS = 40;
const graphState = { display: [] };

function pushHistory(entropy, score) {
  history.push({ entropy, score });
  if (history.length > MAX_POINTS) history.shift();
  graphState.display = history.map((h) => h.entropy);
}

function drawGraph() {
  const canvas = els.graph;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  if (canvas.width !== cssWidth * dpr) {
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const data = graphState.display;
  const maxEntropy = Math.max(80, ...data) * 1.1;

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const y = (cssHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(cssWidth, y);
    ctx.stroke();
  }

  if (data.length < 2) return;

  const stepX = cssWidth / (MAX_POINTS - 1);
  const offsetX = cssWidth - (data.length - 1) * stepX;
  const points = data.map((v, i) => ({
    x: offsetX + i * stepX,
    y: cssHeight - (v / maxEntropy) * (cssHeight - 10) - 5,
  }));

  const lineGradient = ctx.createLinearGradient(0, 0, cssWidth, 0);
  lineGradient.addColorStop(0, '#7c5cff');
  lineGradient.addColorStop(1, '#00d4ff');

  ctx.beginPath();
  ctx.moveTo(points[0].x, cssHeight);
  points.forEach((p, i) => {
    if (i === 0) ctx.lineTo(p.x, p.y);
    else {
      const prev = points[i - 1];
      const midX = (prev.x + p.x) / 2;
      ctx.bezierCurveTo(midX, prev.y, midX, p.y, p.x, p.y);
    }
  });
  ctx.lineTo(points[points.length - 1].x, cssHeight);
  ctx.closePath();
  const fillGradient = ctx.createLinearGradient(0, 0, 0, cssHeight);
  fillGradient.addColorStop(0, 'rgba(124, 92, 255, 0.35)');
  fillGradient.addColorStop(1, 'rgba(124, 92, 255, 0)');
  ctx.fillStyle = fillGradient;
  ctx.fill();

  ctx.beginPath();
  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else {
      const prev = points[i - 1];
      const midX = (prev.x + p.x) / 2;
      ctx.bezierCurveTo(midX, prev.y, midX, p.y, p.x, p.y);
    }
  });
  ctx.strokeStyle = lineGradient;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#00d4ff';
  ctx.fill();
}

/* ---------------- UI update ---------------- */

function updateStrengthUI(pw, source) {
  const result = analyzePassword(pw);
  const hasPw = pw.length > 0;

  if (hasPw) {
    const level = STRENGTH_LEVELS[result.score];
    els.score.textContent = `${result.score + 1}/5`;
    els.score.style.color = level.color;
    els.strengthText.textContent = level.label;
    els.strengthText.style.color = level.color;
    els.statEntropy.textContent = `${result.entropy.toFixed(1)} bits`;
    els.statCrack.textContent = result.crackTime;
    els.statCharset.textContent = String(result.charsetSize);
    animateGaugeTo(result.score);
    pushHistory(result.entropy, result.score);
  } else {
    els.score.textContent = '—';
    els.score.style.color = '';
    els.strengthText.textContent = source === 'test' ? 'টাইপ করুন…' : 'তৈরি করুন বা টাইপ করুন';
    els.strengthText.style.color = '';
    els.statEntropy.textContent = '0 bits';
    els.statCrack.textContent = '—';
    els.statCharset.textContent = '0';
    animateGaugeTo(0);
  }
  drawGraph();
}

function refreshPassword() {
  const pw = generatePassword();
  els.output.textContent = pw;
  els.testInput.value = '';
  updateStrengthUI(pw, 'generate');
}

/* ---------------- Events ---------------- */

els.generateBtn.addEventListener('click', refreshPassword);
els.regenBtn.addEventListener('click', refreshPassword);

els.copyBtn.addEventListener('click', async () => {
  const pw = els.output.textContent;
  if (!pw || pw.startsWith('•')) return;
  try {
    await navigator.clipboard.writeText(pw);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = pw;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  els.copyBtn.classList.add('copied');
  setTimeout(() => els.copyBtn.classList.remove('copied'), 1200);
});

els.lengthRange.addEventListener('input', () => {
  els.lengthValue.textContent = els.lengthRange.value;
  refreshPassword();
});

[els.optUpper, els.optLower, els.optNumber, els.optSymbol].forEach((cb) => {
  cb.addEventListener('change', refreshPassword);
});

els.testInput.addEventListener('input', () => {
  updateStrengthUI(els.testInput.value, 'test');
});

window.addEventListener('resize', drawGraph);

/* ---------------- Init ---------------- */

refreshPassword();
drawGraph();
