// ============ NAVIGATION ============
const navButtons = document.querySelectorAll('.nav-btn');
const views = {
  predict: document.getElementById('view-predict'),
  records: document.getElementById('view-records'),
  insights: document.getElementById('view-insights'),
};
navButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    navButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    Object.values(views).forEach(v => v.classList.add('hidden'));
    views[btn.dataset.view].classList.remove('hidden');
    if (btn.dataset.view === 'records') renderRecords();
    if (btn.dataset.view === 'insights') renderInsights();
  });
});

// ============ RANGE OUTPUT SYNC ============
const rangeConfig = {
  attendance: v => `${v}%`,
  studyHours: v => `${v} hrs`,
  prevScore: v => `${v}`,
  assignmentScore: v => `${v}%`,
  sleepHours: v => `${v} hrs`,
  extracurricular: v => `${v} hrs`,
};
Object.keys(rangeConfig).forEach(id => {
  const input = document.getElementById(id);
  const out = input.nextElementSibling;
  input.addEventListener('input', () => {
    out.textContent = rangeConfig[id](input.value);
  });
});

// ============ STORAGE ============
const STORAGE_KEY = 'edumetric_records';
function getRecords(){
  try{ return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch(e){ return []; }
}
function saveRecords(records){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

// ============ PREDICTION MODEL ============
// Weighted linear model based on common educational research signals.
// Weights sum to 1.0 across normalized (0-100) factors.
const WEIGHTS = {
  attendance: 0.22,
  assignmentScore: 0.20,
  prevScore: 0.20,
  studyHours: 0.14,   // normalized against 40 hrs/week cap
  sleepHours: 0.08,   // normalized against an 8-hour optimum curve
  parentSupport: 0.06, // 1-3 -> 0-100
  internetAccess: 0.04, // 0/1 -> 0/100
  tutoring: 0.03,      // 0/1 -> 0/100
  extracurricular: 0.03, // normalized, mild positive up to a point then flat
};

function normalizeSleep(hours){
  // optimal around 8 hrs; falls off on either side
  const distance = Math.abs(hours - 8);
  return Math.max(0, 100 - distance * 18);
}
function normalizeExtracurricular(hours){
  // mild positive benefit up to ~6 hrs/week, then diminishing/flat
  if (hours <= 6) return (hours / 6) * 100;
  return Math.max(60, 100 - (hours - 6) * 4);
}
function normalizeStudyHours(hours){
  // diminishing returns after ~25 hrs
  const capped = Math.min(hours, 25);
  return (capped / 25) * 100;
}

function predictScore(input){
  const normalized = {
    attendance: input.attendance,
    assignmentScore: input.assignmentScore,
    prevScore: input.prevScore,
    studyHours: normalizeStudyHours(input.studyHours),
    sleepHours: normalizeSleep(input.sleepHours),
    parentSupport: (input.parentSupport / 3) * 100,
    internetAccess: input.internetAccess * 100,
    tutoring: input.tutoring * 100,
    extracurricular: normalizeExtracurricular(input.extracurricular),
  };

  let score = 0;
  for (const key in WEIGHTS){
    score += normalized[key] * WEIGHTS[key];
  }
  score = Math.max(0, Math.min(100, score));
  return { score: Math.round(score * 10) / 10, normalized };
}

function getBand(score){
  if (score >= 85) return { key: 'excellent', label: 'Excellent', color: '#2f6f4f' };
  if (score >= 70) return { key: 'good', label: 'Good', color: '#3f7d52' };
  if (score >= 50) return { key: 'average', label: 'Average', color: '#c08a2e' };
  return { key: 'risk', label: 'At Risk', color: '#b3492f' };
}

function getAdvice(input, normalized, band){
  const advice = [];
  if (input.attendance < 75) advice.push('Attendance is a major factor — aim to attend at least 85% of classes to improve outcomes significantly.');
  if (input.assignmentScore < 70) advice.push('Increase assignment completion rate; consistent submission strongly correlates with higher final scores.');
  if (input.studyHours < 8) advice.push('Consider increasing weekly study time toward 10–15 hours for steady improvement.');
  if (input.sleepHours < 6 || input.sleepHours > 9.5) advice.push('Sleep is currently outside the optimal 7–8 hour range, which can affect concentration and retention.');
  if (input.prevScore < 50 && input.tutoring === 0) advice.push('Given the lower prior score, additional tutoring support could meaningfully improve future performance.');
  if (input.parentSupport === 1) advice.push('Increased parental engagement (checking progress, study routines) tends to boost outcomes.');
  if (input.internetAccess === 0) advice.push('Lack of internet access may limit resources — school or library access programs could help.');
  if (band.key === 'excellent') advice.push('Performance trajectory is strong — maintain current habits and consider mentoring peers.');
  if (advice.length === 0) advice.push('Current habits look balanced. Maintain consistency across attendance, study time, and rest.');
  return advice;
}

// ============ FORM SUBMIT ============
const form = document.getElementById('predict-form');
const resultEmpty = document.getElementById('result-empty');
const resultBody = document.getElementById('result-body');
const ringFg = document.getElementById('ring-fg');
const RING_CIRCUMFERENCE = 2 * Math.PI * 86; // ~540.35

form.addEventListener('submit', (e) => {
  e.preventDefault();

  const input = {
    name: document.getElementById('studentName').value.trim(),
    attendance: Number(document.getElementById('attendance').value),
    studyHours: Number(document.getElementById('studyHours').value),
    prevScore: Number(document.getElementById('prevScore').value),
    assignmentScore: Number(document.getElementById('assignmentScore').value),
    sleepHours: Number(document.getElementById('sleepHours').value),
    extracurricular: Number(document.getElementById('extracurricular').value),
    parentSupport: Number(document.getElementById('parentSupport').value),
    internetAccess: Number(document.getElementById('internetAccess').value),
    tutoring: Number(document.getElementById('tutoring').value),
  };

  const { score, normalized } = predictScore(input);
  const band = getBand(score);
  const advice = getAdvice(input, normalized, band);

  displayResult(input, score, band, normalized, advice);

  // save record
  const records = getRecords();
  records.unshift({
    name: input.name,
    score, band: band.key,
    attendance: input.attendance,
    studyHours: input.studyHours,
    prevScore: input.prevScore,
    date: new Date().toISOString(),
  });
  saveRecords(records);
});

document.getElementById('resetForm').addEventListener('click', () => {
  form.reset();
  document.querySelectorAll('input[type="range"]').forEach(input => {
    const out = input.nextElementSibling;
    out.textContent = rangeConfig[input.id](input.value);
  });
});

function displayResult(input, score, band, normalized, advice){
  resultEmpty.classList.add('hidden');
  resultBody.classList.remove('hidden');

  document.getElementById('score-value').textContent = score;
  document.getElementById('result-name').textContent = input.name || 'Unnamed Student';
  document.getElementById('result-line').textContent =
    `Predicted overall performance score based on ${Object.keys(WEIGHTS).length} weighted factors.`;

  const badge = document.getElementById('risk-badge');
  badge.textContent = band.label;
  badge.style.background = hexToSoft(band.color);
  badge.style.color = band.color;

  const offset = RING_CIRCUMFERENCE - (score / 100) * RING_CIRCUMFERENCE;
  ringFg.style.stroke = band.color;
  // reset then animate
  ringFg.style.transition = 'none';
  ringFg.style.strokeDashoffset = RING_CIRCUMFERENCE;
  requestAnimationFrame(() => {
    ringFg.style.transition = 'stroke-dashoffset 1s ease, stroke 0.4s ease';
    ringFg.style.strokeDashoffset = offset;
  });

  // factor bars
  const factorLabels = {
    attendance: 'Attendance',
    assignmentScore: 'Assignments',
    prevScore: 'Prior Score',
    studyHours: 'Study Hours',
    sleepHours: 'Sleep Quality',
    parentSupport: 'Parental Support',
    internetAccess: 'Internet Access',
    tutoring: 'Tutoring',
    extracurricular: 'Extracurriculars',
  };
  const factorBars = document.getElementById('factor-bars');
  factorBars.innerHTML = '';
  Object.keys(factorLabels).forEach(key => {
    const val = Math.round(normalized[key]);
    const row = document.createElement('div');
    row.className = 'factor-bar-row';
    row.innerHTML = `
      <span>${factorLabels[key]}</span>
      <div class="factor-track"><div class="factor-fill" style="width:0%"></div></div>
      <span>${val}</span>
    `;
    factorBars.appendChild(row);
    requestAnimationFrame(() => {
      row.querySelector('.factor-fill').style.width = val + '%';
    });
  });

  // advice
  const adviceList = document.getElementById('advice-list');
  adviceList.innerHTML = '';
  advice.forEach(text => {
    const li = document.createElement('li');
    li.textContent = text;
    adviceList.appendChild(li);
  });
}

function hexToSoft(hex){
  // crude lighten for badge background
  const map = {
    '#2f6f4f': '#dcebe2',
    '#3f7d52': '#e3efe6',
    '#c08a2e': '#f4e8d4',
    '#b3492f': '#f6e0da',
  };
  return map[hex] || '#eee';
}

// ============ RECORDS VIEW ============
function renderRecords(){
  const records = getRecords();
  const tbody = document.getElementById('records-body');
  const emptyNote = document.getElementById('records-empty');
  tbody.innerHTML = '';

  if (records.length === 0){
    emptyNote.classList.remove('hidden');
    return;
  }
  emptyNote.classList.add('hidden');

  records.forEach((r, idx) => {
    const tr = document.createElement('tr');
    const date = new Date(r.date);
    const dateStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    tr.innerHTML = `
      <td>${escapeHtml(r.name || 'Unnamed')}</td>
      <td>${r.score}</td>
      <td><span class="row-band ${r.band}">${capitalize(r.band)}</span></td>
      <td>${r.attendance}%</td>
      <td>${r.studyHours} hrs</td>
      <td>${r.prevScore}</td>
      <td>${dateStr}</td>
      <td><button class="del-btn" data-idx="${idx}" title="Delete">✕</button></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const records = getRecords();
      records.splice(Number(btn.dataset.idx), 1);
      saveRecords(records);
      renderRecords();
    });
  });
}

document.getElementById('clearRecords').addEventListener('click', () => {
  if (confirm('Clear all saved prediction records? This cannot be undone.')){
    saveRecords([]);
    renderRecords();
  }
});

function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
function capitalize(str){
  if (str === 'risk') return 'At Risk';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ============ INSIGHTS VIEW ============
function renderInsights(){
  const records = getRecords();
  const count = records.length;
  document.getElementById('stat-count').textContent = count;

  if (count === 0){
    document.getElementById('stat-avg').textContent = '—';
    document.getElementById('stat-risk').textContent = '0';
    ['excellent','good','average','risk'].forEach(b => {
      document.getElementById(`band-${b}`).style.width = '0%';
      document.getElementById(`count-${b}`).textContent = '0';
    });
    return;
  }

  const avg = records.reduce((sum, r) => sum + r.score, 0) / count;
  document.getElementById('stat-avg').textContent = (Math.round(avg * 10) / 10);

  const bandCounts = { excellent: 0, good: 0, average: 0, risk: 0 };
  records.forEach(r => bandCounts[r.band]++);

  document.getElementById('stat-risk').textContent = bandCounts.risk;

  Object.keys(bandCounts).forEach(b => {
    const pct = (bandCounts[b] / count) * 100;
    document.getElementById(`band-${b}`).style.width = pct + '%';
    document.getElementById(`count-${b}`).textContent = bandCounts[b];
  });
}

// initial render
renderRecords();
renderInsights();
