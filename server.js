const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'data.json');

// ---- storage ----
function currentMonthKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function defaultData() {
  return {
    budgets: { alimentacao: 3000, combustivel: 1200 },
    currentMonth: currentMonthKey(),
    expensesByMonth: {},
    goals: []
  };
}

function loadData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.expensesByMonth) parsed.expensesByMonth = {};
    if (!parsed.budgets) parsed.budgets = { alimentacao: 3000, combustivel: 1200 };
    if (!parsed.currentMonth) parsed.currentMonth = currentMonthKey();
    if (!parsed.goals) parsed.goals = [];
    return parsed;
  } catch (e) {
    return defaultData();
  }
}

let writeQueue = Promise.resolve();
function saveData(data) {
  writeQueue = writeQueue.then(() => {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  });
  return writeQueue;
}

const state = loadData();
if (!state.expensesByMonth[state.currentMonth]) {
  state.expensesByMonth[state.currentMonth] = [];
}

const app = express();
app.use(express.json());

// ---- state api ----
app.get('/api/state', (req, res) => {
  const month = req.query.month || state.currentMonth;
  res.json({
    currentMonth: state.currentMonth,
    month,
    budgets: state.budgets,
    expenses: state.expensesByMonth[month] || [],
    months: Object.keys(state.expensesByMonth).sort()
  });
});

app.post('/api/expenses', async (req, res) => {
  const { category, value, desc, date } = req.body || {};
  if (!['alimentacao', 'combustivel'].includes(category)) {
    return res.status(400).json({ error: 'Categoria inválida.' });
  }
  const numValue = Number(value);
  if (!Number.isFinite(numValue) || numValue <= 0) {
    return res.status(400).json({ error: 'Valor inválido.' });
  }
  const expense = {
    id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    category,
    value: numValue,
    desc: typeof desc === 'string' ? desc.slice(0, 200) : '',
    date: /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : new Date().toISOString().slice(0, 10)
  };
  if (!state.expensesByMonth[state.currentMonth]) state.expensesByMonth[state.currentMonth] = [];
  state.expensesByMonth[state.currentMonth].push(expense);
  await saveData(state);
  res.json({ ok: true, expense });
});

app.delete('/api/expenses/:id', async (req, res) => {
  const month = req.query.month || state.currentMonth;
  const list = state.expensesByMonth[month] || [];
  state.expensesByMonth[month] = list.filter(e => e.id !== req.params.id);
  await saveData(state);
  res.json({ ok: true });
});

app.put('/api/budgets', async (req, res) => {
  const { alimentacao, combustivel } = req.body || {};
  if (alimentacao !== undefined) {
    const v = Number(alimentacao);
    if (!Number.isFinite(v) || v < 0) return res.status(400).json({ error: 'Orçamento inválido.' });
    state.budgets.alimentacao = v;
  }
  if (combustivel !== undefined) {
    const v = Number(combustivel);
    if (!Number.isFinite(v) || v < 0) return res.status(400).json({ error: 'Orçamento inválido.' });
    state.budgets.combustivel = v;
  }
  await saveData(state);
  res.json({ ok: true, budgets: state.budgets });
});

// ---- goals api ----
app.get('/api/goals', (req, res) => {
  res.json({ goals: state.goals });
});

app.post('/api/goals', async (req, res) => {
  const { name, target, saved, deadline } = req.body || {};
  const trimmedName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
  if (!trimmedName) {
    return res.status(400).json({ error: 'Nome da meta é obrigatório.' });
  }
  const numTarget = Number(target);
  if (!Number.isFinite(numTarget) || numTarget <= 0) {
    return res.status(400).json({ error: 'Valor alvo inválido.' });
  }
  const numSaved = Number(saved) || 0;
  if (numSaved < 0) {
    return res.status(400).json({ error: 'Valor guardado inválido.' });
  }
  const goal = {
    id: 'goal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    name: trimmedName,
    target: numTarget,
    saved: numSaved,
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(deadline || '') ? deadline : null
  };
  state.goals.push(goal);
  await saveData(state);
  res.json({ ok: true, goal });
});

app.put('/api/goals/:id', async (req, res) => {
  const goal = state.goals.find(g => g.id === req.params.id);
  if (!goal) return res.status(404).json({ error: 'Meta não encontrada.' });
  const { name, target, saved, deadline } = req.body || {};
  if (name !== undefined) {
    const trimmedName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
    if (!trimmedName) return res.status(400).json({ error: 'Nome da meta é obrigatório.' });
    goal.name = trimmedName;
  }
  if (target !== undefined) {
    const v = Number(target);
    if (!Number.isFinite(v) || v <= 0) return res.status(400).json({ error: 'Valor alvo inválido.' });
    goal.target = v;
  }
  if (saved !== undefined) {
    const v = Number(saved);
    if (!Number.isFinite(v) || v < 0) return res.status(400).json({ error: 'Valor guardado inválido.' });
    goal.saved = v;
  }
  if (deadline !== undefined) {
    goal.deadline = /^\d{4}-\d{2}-\d{2}$/.test(deadline || '') ? deadline : null;
  }
  await saveData(state);
  res.json({ ok: true, goal });
});

app.delete('/api/goals/:id', async (req, res) => {
  state.goals = state.goals.filter(g => g.id !== req.params.id);
  await saveData(state);
  res.json({ ok: true });
});

app.post('/api/new-month', async (req, res) => {
  const [y, m] = state.currentMonth.split('-').map(Number);
  const d = new Date(y, m, 1); // dia 1 do mês seguinte ao currentMonth
  const newKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  state.currentMonth = newKey;
  if (!state.expensesByMonth[newKey]) state.expensesByMonth[newKey] = [];
  await saveData(state);
  res.json({ ok: true, currentMonth: newKey });
});

// ---- static ----
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log('Finanças Família rodando na porta ' + PORT);
});
