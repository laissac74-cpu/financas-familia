let state = {
  budgets: { alimentacao: 3000, combustivel: 1200 },
  currentMonth: null,
  viewMonth: null,
  expenses: [],
  months: [],
  goals: []
};

function fmt(v) {
  return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function monthLabel(key) {
  const [y, m] = key.split('-');
  const names = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  return names[parseInt(m, 10) - 1] + ' de ' + y;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

async function api(path, options) {
  const res = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erro na requisição.');
  return data;
}

// ---------- TABS ----------
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
  });
});

// ---------- POTE DO MÊS ----------
let appInitialized = false;

async function initApp() {
  if (!appInitialized) {
    appInitialized = true;
    renderTimeline();
  }
  await Promise.all([loadState(), loadGoals()]);
}

async function loadState(month) {
  try {
    const qs = month ? ('?month=' + encodeURIComponent(month)) : '';
    const data = await api('/api/state' + qs);
    state.budgets = data.budgets;
    state.currentMonth = data.currentMonth;
    state.viewMonth = data.month;
    state.expenses = data.expenses;
    state.months = data.months;
    renderMonthSelect();
    render();
  } catch (e) {
    showToast('Não foi possível carregar os dados.');
  }
}

function renderMonthSelect() {
  const sel = document.getElementById('monthSelect');
  const months = new Set(state.months);
  months.add(state.currentMonth);
  const sorted = Array.from(months).sort();
  sel.innerHTML = sorted.map(m => `<option value="${m}"${m === state.viewMonth ? ' selected' : ''}>${monthLabel(m)}</option>`).join('');
}

document.getElementById('monthSelect').addEventListener('change', function () {
  loadState(this.value);
});

function render() {
  const isCurrent = state.viewMonth === state.currentMonth;
  document.getElementById('monthLabel').textContent = monthLabel(state.viewMonth) + (isCurrent ? ' — pote da Laís e do Enzo' : ' (histórico)');

  const spentBy = { alimentacao: 0, combustivel: 0 };
  state.expenses.forEach(e => { spentBy[e.category] += e.value; });

  renderJar('food', 'alimentacao', spentBy.alimentacao);
  renderJar('fuel', 'combustivel', spentBy.combustivel);

  const totalBudget = state.budgets.alimentacao + state.budgets.combustivel;
  const totalSpent = spentBy.alimentacao + spentBy.combustivel;
  const totalRemain = totalBudget - totalSpent;

  document.getElementById('totalRemaining').textContent = fmt(totalRemain);
  document.getElementById('totalSpent').textContent = fmt(totalSpent);

  renderList();

  const form = document.getElementById('expenseForm');
  form.style.opacity = isCurrent ? '1' : '0.5';
  form.querySelectorAll('input, select, button').forEach(el => el.disabled = !isCurrent);
}

function renderJar(suffix, cat, spent) {
  const budget = state.budgets[cat];
  const remain = budget - spent;
  const pct = budget > 0 ? Math.min(spent / budget, 1) * 100 : 0;
  const fillId = 'fill' + suffix.charAt(0).toUpperCase() + suffix.slice(1);
  const fill = document.getElementById(fillId);
  fill.style.height = pct + '%';
  fill.className = 'jar-fill ' + suffix + (spent > budget ? ' over' : '');

  const remainId = 'remain' + suffix.charAt(0).toUpperCase() + suffix.slice(1);
  const remainEl = document.getElementById(remainId);
  remainEl.textContent = fmt(remain);
  remainEl.style.color = remain < 0 ? '#B23A3A' : 'var(--plum)';

  document.getElementById('of' + suffix.charAt(0).toUpperCase() + suffix.slice(1)).textContent = 'de ' + fmt(budget);
}

function renderList() {
  const list = document.getElementById('expenseList');
  if (state.expenses.length === 0) {
    list.innerHTML = '<div class="empty">Nenhum gasto lançado ainda neste mês.</div>';
    return;
  }
  const sorted = [...state.expenses].sort((a, b) => b.date.localeCompare(a.date));
  const isCurrent = state.viewMonth === state.currentMonth;
  list.innerHTML = sorted.map(e => {
    const dateFmt = new Date(e.date + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
    const catLabel = e.category === 'alimentacao' ? 'Alimentação' : 'Combustível';
    const catClass = e.category === 'alimentacao' ? 'food' : 'fuel';
    return `<div class="item">
      <div class="item-main">
        <span class="item-desc">${escapeHtml(e.desc || catLabel)}</span>
        <span class="item-meta"><span class="badge ${catClass}">${catLabel}</span> &nbsp;${dateFmt}</span>
      </div>
      <div style="display:flex;align-items:center;">
        <span class="item-val">${fmt(e.value)}</span>
        ${isCurrent ? `<button class="item-del" onclick="deleteExpense('${e.id}')">×</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

async function deleteExpense(id) {
  try {
    await api('/api/expenses/' + id, { method: 'DELETE' });
    state.expenses = state.expenses.filter(e => e.id !== id);
    render();
  } catch (e) {
    showToast('Não foi possível excluir. Tente de novo.');
  }
}

document.getElementById('expenseForm').addEventListener('submit', async function (ev) {
  ev.preventDefault();
  const category = document.getElementById('inpCategory').value;
  const valor = parseFloat(document.getElementById('inpValor').value);
  const desc = document.getElementById('inpDesc').value.trim();
  let data = document.getElementById('inpData').value;
  if (!data) data = new Date().toISOString().slice(0, 10);

  if (!valor || valor <= 0) {
    showToast('Digite um valor válido.');
    return;
  }

  try {
    const res = await api('/api/expenses', {
      method: 'POST',
      body: JSON.stringify({ category, value: valor, desc, date: data })
    });
    state.expenses.push(res.expense);
    render();
    document.getElementById('inpValor').value = '';
    document.getElementById('inpDesc').value = '';
    showToast('Gasto lançado!');
  } catch (e) {
    showToast('Não foi possível salvar. Tente de novo.');
  }
});

async function editBudget(cat) {
  const current = state.budgets[cat];
  const label = cat === 'alimentacao' ? 'Alimentação' : 'Combustível';
  const input = prompt('Novo orçamento mensal para ' + label + ':', current);
  if (input === null) return;
  const val = parseFloat(input.replace(',', '.'));
  if (isNaN(val) || val < 0) {
    showToast('Valor inválido.');
    return;
  }
  try {
    const res = await api('/api/budgets', {
      method: 'PUT',
      body: JSON.stringify({ [cat]: val })
    });
    state.budgets = res.budgets;
    render();
  } catch (e) {
    showToast('Não foi possível salvar o orçamento.');
  }
}

document.getElementById('newMonthBtn').addEventListener('click', async function () {
  const ok = confirm('Isso vai arquivar os gastos deste mês e começar um mês novo, zerado. Continuar?');
  if (!ok) return;
  try {
    const res = await api('/api/new-month', { method: 'POST' });
    await loadState(res.currentMonth);
    showToast('Novo mês iniciado!');
  } catch (e) {
    showToast('Não foi possível iniciar o novo mês.');
  }
});

document.getElementById('inpData').valueAsDate = new Date();

// ---------- METAS ----------
async function loadGoals() {
  try {
    const data = await api('/api/goals');
    state.goals = data.goals;
    renderGoals();
  } catch (e) {
    showToast('Não foi possível carregar as metas.');
  }
}

function renderGoals() {
  const list = document.getElementById('goalsList');
  if (state.goals.length === 0) {
    list.innerHTML = '<div class="empty">Nenhuma meta cadastrada ainda.</div>';
    return;
  }
  const sorted = [...state.goals].sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  list.innerHTML = sorted.map(g => {
    const pct = g.target > 0 ? Math.min(g.saved / g.target, 1) * 100 : 0;
    const done = g.saved >= g.target;
    const deadlineFmt = g.deadline ? new Date(g.deadline + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    return `<div class="goal-card">
      <div class="goal-top">
        <span class="goal-name">${escapeHtml(g.name)}</span>
        ${deadlineFmt ? `<span class="goal-deadline">até ${deadlineFmt}</span>` : ''}
      </div>
      <div class="goal-track"><div class="goal-fill${done ? ' done' : ''}" style="width:${pct}%"></div></div>
      <div class="goal-numbers">
        <span class="goal-saved">${fmt(g.saved)} <span style="font-weight:400;color:#8A7A83;">de ${fmt(g.target)}</span></span>
        <span class="goal-pct">${done ? 'concluída!' : Math.round(pct) + '%'}</span>
      </div>
      <div class="goal-actions">
        <button class="edit-btn" onclick="editGoalSaved('${g.id}')">ajustar guardado</button>
        <button class="del-btn" onclick="deleteGoal('${g.id}')">excluir</button>
      </div>
    </div>`;
  }).join('');
}

document.getElementById('goalForm').addEventListener('submit', async function (ev) {
  ev.preventDefault();
  const name = document.getElementById('goalName').value.trim();
  const target = parseFloat(document.getElementById('goalTarget').value);
  const saved = parseFloat(document.getElementById('goalSaved').value) || 0;
  const deadline = document.getElementById('goalDeadline').value || null;

  if (!name) {
    showToast('Digite um nome para a meta.');
    return;
  }
  if (!target || target <= 0) {
    showToast('Digite um valor alvo válido.');
    return;
  }

  try {
    const res = await api('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ name, target, saved, deadline })
    });
    state.goals.push(res.goal);
    renderGoals();
    document.getElementById('goalForm').reset();
    showToast('Meta criada!');
  } catch (e) {
    showToast('Não foi possível criar a meta.');
  }
});

async function editGoalSaved(id) {
  const goal = state.goals.find(g => g.id === id);
  if (!goal) return;
  const input = prompt('Quanto já foi guardado para "' + goal.name + '"?', goal.saved);
  if (input === null) return;
  const val = parseFloat(input.replace(',', '.'));
  if (isNaN(val) || val < 0) {
    showToast('Valor inválido.');
    return;
  }
  try {
    const res = await api('/api/goals/' + id, {
      method: 'PUT',
      body: JSON.stringify({ saved: val })
    });
    Object.assign(goal, res.goal);
    renderGoals();
  } catch (e) {
    showToast('Não foi possível salvar.');
  }
}

async function deleteGoal(id) {
  const goal = state.goals.find(g => g.id === id);
  if (!goal) return;
  const ok = confirm('Excluir a meta "' + goal.name + '"?');
  if (!ok) return;
  try {
    await api('/api/goals/' + id, { method: 'DELETE' });
    state.goals = state.goals.filter(g => g.id !== id);
    renderGoals();
  } catch (e) {
    showToast('Não foi possível excluir.');
  }
}

// ---------- RESUMO (timeline estática) ----------
function renderTimeline() {
  const data = [
    { m: 'Jul', v: -5653.44 },
    { m: 'Ago', v: 1372.36 },
    { m: 'Set', v: 1439.19 },
    { m: 'Out', v: 5557.94 },
    { m: 'Nov', v: 10275.84 },
    { m: 'Dez', v: 14993.74 }
  ];
  const maxAbs = Math.max(...data.map(d => Math.abs(d.v)));
  const tl = document.getElementById('timeline');
  data.forEach(d => {
    const heightPct = Math.max((Math.abs(d.v) / maxAbs) * 100, 6);
    const isPos = d.v >= 0;
    const div = document.createElement('div');
    div.className = 'tl-item';
    div.innerHTML = `
      <div class="tl-month">${d.m}</div>
      <div class="tl-bar-track">
        <div class="tl-bar ${isPos ? 'pos' : 'neg'}" style="height:${heightPct}%"></div>
      </div>
      <div class="tl-val ${isPos ? 'pos' : 'neg'}">${isPos ? '+' : '−'}${Math.abs(d.v).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</div>
    `;
    tl.appendChild(div);
  });
}

initApp();
