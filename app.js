'use strict';

/* ------------------------------------------------------------------ */
/*  Ledger — a small personal finance dashboard                         */
/*  Data lives in Supabase (Postgres) with Supabase Auth.               */
/*  JSON export remains the manual backup; import/migration is later.   */
/* ------------------------------------------------------------------ */

const SUPABASE_URL = window.SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = window.SUPABASE_PUBLISHABLE_KEY;

const supabaseClient = (window.supabase && SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

const DEFAULT_CATEGORIES = [
  { id: 'food', name: 'Food & Dining', color: '#F97316', type: 'expense' },
  { id: 'groceries', name: 'Groceries', color: '#22C55E', type: 'expense' },
  { id: 'transport', name: 'Transport', color: '#3B82F6', type: 'expense' },
  { id: 'shopping', name: 'Shopping', color: '#A855F7', type: 'expense' },
  { id: 'bills', name: 'Bills & Utilities', color: '#06B6D4', type: 'expense' },
  { id: 'health', name: 'Health', color: '#EF4444', type: 'expense' },
  { id: 'entertainment', name: 'Entertainment', color: '#EC4899', type: 'expense' },
  { id: 'education', name: 'Education', color: '#8B5CF6', type: 'expense' },
  { id: 'subscriptions', name: 'Subscriptions', color: '#EAB308', type: 'expense' },
  { id: 'other', name: 'Other', color: '#64748B', type: 'expense' },
  { id: 'salary', name: 'Salary', color: '#619FE6', type: 'income' },
  { id: 'freelance', name: 'Freelance', color: '#A2D3F6', type: 'income' },
  { id: 'investments', name: 'Investments', color: '#3E659C', type: 'income' },
  { id: 'other-income', name: 'Other income', color: '#8A97A3', type: 'income' },
];

const INCOME_DEFAULTS = DEFAULT_CATEGORIES.filter((category) => category.type === 'income');
const CURRENCY_CODES = ['INR', 'USD', 'EUR', 'GBP'];
const CURRENCY_LOCALES = { INR: 'en-IN', USD: 'en-US', EUR: 'en-US', GBP: 'en-GB' };
const CURRENCY_SYMBOL = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };
const CATEGORY_PALETTE = [
  '#F97316', '#22C55E', '#3B82F6', '#A855F7', '#06B6D4',
  '#EF4444', '#EC4899', '#8B5CF6', '#EAB308', '#64748B',
  '#619FE6', '#A2D3F6', '#3E659C', '#8A97A3',
];
const VIEWS = ['dashboard', 'transactions', 'reports', 'settings'];

const VIEW_META = {
  dashboard: {
    title: 'Dashboard',
    subtitle: () => `Your financial overview for ${formatMonthLabel(state.month)}`,
    documentTitle: () => `Dashboard — ${formatMonthLabel(state.month)}`,
  },
  transactions: {
    title: 'Transactions',
    subtitle: () => 'Every income and expense you have logged',
    documentTitle: () => 'Transactions',
  },
  reports: {
    title: 'Monthly report',
    subtitle: () => `A closer look at ${formatMonthLabel(state.month)}`,
    documentTitle: () => `Report — ${formatMonthLabel(state.month)}`,
  },
  settings: {
    title: 'Settings',
    subtitle: () => 'Preferences, categories and your data',
    documentTitle: () => 'Settings',
  },
};

/* ------------------------------------------------------------------ */
/*  Small helpers                                                      */
/* ------------------------------------------------------------------ */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function truncate(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function sumAmounts(list) {
  return list.reduce((total, transaction) => total + transaction.amount, 0);
}

function toast(message, type = 'success') {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast show${type === 'error' ? ' error' : ''}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    el.className = 'toast';
  }, 3400);
}

function iconSVG(name) {
  const icons = {
    receipt: '<path d="M6 3h12l-1 18-3-4-3 4-3-4-1 2V3z"/><path d="M9 8h6M9 12h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>',
    inbox: '<path d="M3 12l4-4 4 4 4-4 4 4v8H3v-8z"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h12a3 3 0 0 1 3 3v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M16 12h2.5"/>',
    alert: '<path d="M12 8v5M12 16h.01"/><path d="M10.3 3.8L2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0z"/>',
    tag: '<path d="M3 12l9-9 9 9-9 9-9-9z"/><circle cx="15" cy="9" r="1"/>',
    pencil: '<path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M14 6l4 4"/>',
    trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    'arrow-up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
    'arrow-down': '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    'chevron-left': '<path d="M15 5l-7 7 7 7"/>',
    'chevron-right': '<path d="M9 5l7 7-7 7"/>',
    transfer: '<path d="M4 12h16M13 6l6 6-6 6"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.inbox}</svg>`;
}

function emptyStateHTML({ icon = 'inbox', title, message, actionLabel = null, actionAction = 'add' }) {
  return `<div class="empty-state">
    <div class="empty-icon">${iconSVG(icon)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(message)}</p>
    ${actionLabel ? `<button type="button" class="btn btn-primary btn-sm" data-action="${esc(actionAction)}">${esc(actionLabel)}</button>` : ''}
  </div>`;
}

/* ------------------------------------------------------------------ */
/*  Dates and months                                                   */
/* ------------------------------------------------------------------ */

function isValidISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function monthKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function parseMonthKey(key) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

function shiftMonth(key, delta) {
  const date = parseMonthKey(key);
  return monthKey(new Date(date.getFullYear(), date.getMonth() + delta, 1));
}

function daysInMonth(key) {
  const date = parseMonthKey(key);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function currentMonthKey() {
  return monthKey(new Date());
}

function monthKeyFromISO(iso) {
  const [year, month] = iso.split('-').map(Number);
  return `${year}-${pad2(month)}`;
}

function todayISO() {
  const today = new Date();
  return `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
}

function dateFromISO(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(iso, options) {
  return dateFromISO(iso).toLocaleDateString(undefined, options || {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatMonthLabel(key) {
  return parseMonthKey(key).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function monthRangeLabel(key) {
  const date = parseMonthKey(key);
  const last = daysInMonth(key);
  const monthShort = date.toLocaleDateString(undefined, { month: 'short' });
  return `${date.getDate()}–${last} ${monthShort} ${date.getFullYear()}`;
}

/* ------------------------------------------------------------------ */
/*  Money formatting                                                   */
/* ------------------------------------------------------------------ */

function money(value) {
  const amount = Number(value) || 0;
  const locale = CURRENCY_LOCALES[state.settings.currency] || 'en-IN';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: state.settings.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function compactMoney(value) {
  const amount = Number(value) || 0;
  const locale = CURRENCY_LOCALES[state.settings.currency] || 'en-IN';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: state.settings.currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(amount);
  } catch (error) {
    return money(amount);
  }
}

/* ------------------------------------------------------------------ */
/*  Categories, storage and state                                       */
/* ------------------------------------------------------------------ */

function categoryById(id) {
  return state.settings.categories.find((category) => category.id === id)
    || { id, name: id, color: '#64748B', type: 'expense' };
}

function categoryName(id) {
  return categoryById(id).name;
}

function categoryColor(id) {
  return categoryById(id).color;
}

function sanitizeCategory(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 40) : '';
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : '';
  if (!id || !name) return null;
  const color = typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
    ? raw.color
    : '#64748B';
  const type = raw.type === 'income' ? 'income' : 'expense';
  return { id, name, color, type };
}

function defaultSettings() {
  return {
    currency: 'INR',
    budget: 0,
    goal: null,
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category })),
    incomeSeeded: true,
  };
}

function normalizeGoal(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const target = Number(raw.target);
  if (!Number.isFinite(target) || target <= 0) return null;
  const saved = Number(raw.saved);
  return {
    name: String(raw.name || 'Savings goal').trim().slice(0, 40) || 'Savings goal',
    target: round2(target),
    saved: Number.isFinite(saved) && saved >= 0 ? round2(saved) : 0,
  };
}

function normalizeSettings(raw) {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;

  const categories = Array.isArray(raw.categories)
    ? raw.categories.map(sanitizeCategory).filter(Boolean)
    : [];
  const seen = new Set();
  const uniqueCategories = categories.filter((category) => {
    if (seen.has(category.id)) return false;
    seen.add(category.id);
    return true;
  });

  const list = uniqueCategories.length ? uniqueCategories : base.categories;

  // Legacy settings had expense-only categories. Seed income categories once.
  let incomeSeeded = raw.incomeSeeded === true;
  if (!incomeSeeded) {
    const hasIncome = list.some((category) => category.type === 'income');
    if (!hasIncome) {
      for (const fallback of INCOME_DEFAULTS) {
        const exists = list.some((category) => (
          category.id === fallback.id
          || category.name.toLowerCase() === fallback.name.toLowerCase()
        ));
        if (!exists) list.push({ ...fallback });
      }
    }
    incomeSeeded = true;
  }

  const budgetNumber = Number(raw.budget);
  const budget = Number.isFinite(budgetNumber) && budgetNumber > 0
    ? round2(budgetNumber)
    : 0;

  return {
    currency: CURRENCY_CODES.includes(raw.currency) ? raw.currency : 'INR',
    budget,
    goal: normalizeGoal(raw.goal),
    categories: list,
    incomeSeeded: true,
  };
}

function mapTransactionRow(row) {
  return {
    id: row.id,
    date: row.occurred_on,
    amount: Number(row.amount),
    type: row.type === 'income' ? 'income' : 'expense',
    category: row.category,
    note: row.note || '',
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

function parseTransaction(item) {
  if (!item || typeof item !== 'object') return null;
  const amount = Number(item.amount);
  const date = typeof item.date === 'string' ? item.date : '';
  if (!isValidISODate(date) || !Number.isFinite(amount) || amount <= 0) return null;

  return {
    id: typeof item.id === 'string' && item.id ? item.id : uid(),
    date,
    amount: round2(amount),
    type: item.type === 'income' ? 'income' : 'expense',
    category: typeof item.category === 'string' && item.category ? item.category.slice(0, 40) : 'other',
    note: typeof item.note === 'string' ? item.note.trim().slice(0, 200) : '',
    createdAt: Number(item.createdAt) || Date.now(),
    updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now(),
  };
}

function dedupeIds(list) {
  const seen = new Set();
  return list.map((transaction) => {
    if (seen.has(transaction.id)) return { ...transaction, id: uid() };
    seen.add(transaction.id);
    return transaction;
  });
}

function requireSupabase() {
  if (!supabaseClient) {
    throw new Error('Supabase is not available. Check the CDN and supabase-config.js.');
  }
  return supabaseClient;
}

async function loadTransactionsFromCloud() {
  const client = requireSupabase();
  const { data, error } = await client.from('transactions').select('*');
  if (error) throw error;
  return (data || []).map(mapTransactionRow);
}

async function loadSettingsFromCloud() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_settings')
    .select('*')
    .eq('user_id', state.userId)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    const defaults = defaultSettings();
    await saveSettingsToCloud(defaults);
    return defaults;
  }

  return normalizeSettings({
    currency: data.currency,
    budget: Number(data.budget),
    goal: data.goal,
    categories: data.categories,
    incomeSeeded: data.income_seeded,
  });
}

async function saveSettingsToCloud(settings) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('user_settings')
    .upsert({
      user_id: state.userId,
      currency: settings.currency,
      budget: settings.budget,
      goal: settings.goal,
      categories: settings.categories,
      income_seeded: settings.incomeSeeded,
    }, { onConflict: 'user_id' })
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function insertTransactionToCloud(input) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('transactions')
    .insert({
      user_id: state.userId,
      occurred_on: input.date,
      amount: input.amount,
      type: input.type,
      category: input.category,
      category_name: categoryName(input.category),
      note: input.note,
    })
    .select()
    .single();

  if (error) throw error;
  return mapTransactionRow(data);
}

async function updateTransactionToCloud(id, input) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('transactions')
    .update({
      occurred_on: input.date,
      amount: input.amount,
      type: input.type,
      category: input.category,
      category_name: categoryName(input.category),
      note: input.note,
    })
    .eq('id', id)
    .eq('user_id', state.userId)
    .select()
    .single();

  if (error) throw error;
  return mapTransactionRow(data);
}

async function deleteTransactionRow(id) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('transactions')
    .delete()
    .eq('id', id)
    .eq('user_id', state.userId)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Transaction not found or not accessible.');
}

async function clearTransactionsCloud() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('transactions')
    .delete()
    .eq('user_id', state.userId)
    .select('id');

  if (error) throw error;
  return data ? data.length : 0;
}

const state = {
  transactions: [],
  settings: defaultSettings(),
  view: 'dashboard',
  month: currentMonthKey(),
  query: '',
  categoryFilter: 'all',
  txType: 'all',
  sort: 'newest',
  dashType: 'all',
  editingId: null,
  dialogType: 'expense',
  userId: null,
  userEmail: '',
  ready: false,
  loading: false,
};

/* ------------------------------------------------------------------ */
/*  Aggregation and filters                                            */
/* ------------------------------------------------------------------ */

function summarize(transactions) {
  let income = 0;
  let expenses = 0;
  for (const transaction of transactions) {
    if (transaction.type === 'income') income += transaction.amount;
    else expenses += transaction.amount;
  }
  return {
    income,
    expenses,
    net: income - expenses,
    count: transactions.length,
  };
}

function transactionsInMonth(key) {
  return state.transactions.filter((transaction) => transaction.date.startsWith(`${key}-`));
}

function categoryTotals(list) {
  const totals = new Map();
  for (const transaction of list) {
    const current = totals.get(transaction.category)
      || { category: transaction.category, total: 0, count: 0 };
    current.total += transaction.amount;
    current.count += 1;
    totals.set(transaction.category, current);
  }
  return Array.from(totals.values()).sort((a, b) => b.total - a.total);
}

function getFilteredTransactions() {
  let list = state.transactions.slice();

  if (state.txType !== 'all') {
    list = list.filter((transaction) => transaction.type === state.txType);
  }

  const query = state.query.trim().toLowerCase();
  if (query) {
    list = list.filter((transaction) => (
      categoryName(transaction.category).toLowerCase().includes(query)
      || transaction.note.toLowerCase().includes(query)
    ));
  }

  if (state.categoryFilter !== 'all') {
    list = list.filter((transaction) => transaction.category === state.categoryFilter);
  }

  switch (state.sort) {
    case 'oldest':
      list.sort((a, b) => a.date.localeCompare(b.date) || b.createdAt - a.createdAt);
      break;
    case 'amount-desc':
      list.sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date));
      break;
    case 'amount-asc':
      list.sort((a, b) => a.amount - b.amount || b.date.localeCompare(a.date));
      break;
    default:
      list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  return list;
}

/* ------------------------------------------------------------------ */
/*  Shared markup                                                      */
/* ------------------------------------------------------------------ */

function txRowHTML(transaction, withActions) {
  const category = categoryById(transaction.category);
  const amount = transaction.type === 'income'
    ? `+${money(transaction.amount)}`
    : `−${money(transaction.amount)}`;
  const dateLabel = formatDate(transaction.date, { day: '2-digit', month: 'short', year: 'numeric' });
  const note = transaction.note
    ? `${esc(transaction.note)} · ${esc(dateLabel)}`
    : esc(dateLabel);

  return `<div class="tx-row">
    <div class="tx-icon ${transaction.type}">${iconSVG(transaction.type === 'income' ? 'arrow-up' : 'arrow-down')}</div>
    <div class="tx-main">
      <span class="tx-cat"><span class="dot" style="background:${esc(category.color)}"></span>${esc(category.name)}</span>
      <span class="tx-note">${note}</span>
    </div>
    <div class="tx-amount ${transaction.type}">${amount}</div>
    ${withActions ? `<div class="tx-actions">
      <button type="button" class="icon-btn" data-action="edit" data-id="${esc(transaction.id)}"
        aria-label="Edit ${esc(category.name)} ${transaction.type}" title="Edit">${iconSVG('pencil')}</button>
      <button type="button" class="icon-btn danger" data-action="delete" data-id="${esc(transaction.id)}"
        aria-label="Delete ${esc(category.name)} ${transaction.type}" title="Delete">${iconSVG('trash')}</button>
    </div>` : ''}
  </div>`;
}

function renderBreakdownList(host, list, type) {
  const entries = categoryTotals(list.filter((transaction) => transaction.type === type));
  const total = entries.reduce((sum, entry) => sum + entry.total, 0);

  if (!entries.length) {
    host.innerHTML = emptyStateHTML({
      icon: type === 'income' ? 'wallet' : 'tag',
      title: type === 'income' ? 'No income yet' : 'No expenses yet',
      message: type === 'income'
        ? 'Add an income transaction to see your sources for this month.'
        : "Add an expense to see where this month's spending went.",
      actionLabel: 'Add transaction',
    });
    return;
  }

  const max = entries[0].total;

  host.innerHTML = entries.map((entry) => {
    const category = categoryById(entry.category);
    const share = total > 0 ? (entry.total / total) * 100 : 0;
    return `<button type="button" class="cat-row" data-category="${esc(category.id)}"
      aria-label="Show ${esc(category.name)} ${type} transactions">
      <span class="cat-dot" style="background:${esc(category.color)}"></span>
      <span class="cat-body">
        <span class="cat-top">
          <span class="cat-name">${esc(category.name)}<span class="cat-count">${entry.count} · ${Math.round(share)}%</span></span>
          <span class="cat-amount">${money(entry.total)}</span>
        </span>
        <span class="cat-bar"><span style="width:${Math.max(3, (entry.total / max) * 100).toFixed(1)}%;background:${esc(category.color)}"></span></span>
      </span>
    </button>`;
  }).join('');
}

/* ------------------------------------------------------------------ */
/*  Dashboard                                                          */
/* ------------------------------------------------------------------ */

function incomeChangeFoot(current, previous) {
  if (previous === 0 && current === 0) return '<span class="muted-text">No income last month</span>';
  if (previous === 0) return `<span class="up">New</span> ${money(current)} this month`;
  const diff = current - previous;
  return `<span class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? 'Up' : 'Down'}</span> ${money(Math.abs(diff))} vs last month`;
}

function expenseChangeFoot(current, previous) {
  if (previous === 0 && current === 0) return '<span class="muted-text">No spending last month</span>';
  if (previous === 0) return `<span class="down">New</span> ${money(current)} this month`;
  const diff = current - previous;
  return `<span class="${diff > 0 ? 'down' : 'up'}">${diff > 0 ? 'Up' : 'Down'}</span> ${money(Math.abs(diff))} vs last month`;
}

function netChangeFoot(current, previous) {
  if (previous === 0 && current === 0) return '<span class="muted-text">No change last month</span>';
  if (previous === 0) return `<span class="up">New</span> ${money(current)} this month`;
  const diff = current - previous;
  return `<span class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? 'Up' : 'Down'}</span> ${money(Math.abs(diff))} vs last month`;
}

function savingsChangeFoot(total, previous) {
  if (total.income === 0 && previous.income === 0) {
    return '<span class="muted-text">No income this month</span>';
  }
  const rate = total.income > 0 ? (total.net / total.income) * 100 : null;
  const previousRate = previous.income > 0 ? (previous.net / previous.income) * 100 : null;
  if (rate === null) return '<span class="muted-text">No income this month</span>';
  if (previousRate === null) return '<span class="muted-text">No income last month</span>';
  const diff = rate - previousRate;
  return `<span class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? 'Up' : 'Down'}</span> ${Math.abs(diff).toFixed(1)} pts vs last month`;
}

function renderCashflowChart() {
  const host = $('#cashflow-chart');
  const months = Array.from({ length: 6 }, (_, index) => shiftMonth(state.month, index - 5));
  const data = months.map((key) => {
    const list = transactionsInMonth(key);
    return { key, list, summary: summarize(list) };
  });
  const hasData = data.some((entry) => entry.summary.income > 0 || sumAmounts(entry.list) > 0);

  if (!hasData) {
    host.innerHTML = `<div class="empty-chart">
      <strong>No cash flow yet</strong>
      <span>Add an income or expense to see the last six months.</span>
      <button type="button" class="btn btn-primary btn-sm" data-action="add">Add transaction</button>
    </div>`;
    $('#cashflow-legend').innerHTML = '';
    return;
  }

  const allExpenses = state.transactions.filter((transaction) => (
    transaction.type === 'expense'
    && months.some((month) => transaction.date.startsWith(`${month}-`))
  ));
  const totals = categoryTotals(allExpenses);
  const topEntries = totals.slice(0, 4);
  const topIds = new Set(topEntries.map((entry) => entry.category));

  const maxValue = Math.max(1, ...data.map((entry) => Math.max(entry.summary.income, sumAmounts(entry.list))));
  const width = 920;
  const height = 340;
  const pad = { top: 26, right: 24, bottom: 46, left: 78 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const slot = plotWidth / 6;
  const barWidth = Math.min(72, slot * 0.46);
  const baseline = pad.top + plotHeight;

  let grid = '';
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = (maxValue * tick) / 4;
    const y = baseline - (value / maxValue) * plotHeight;
    grid += `<line x1="${pad.left}" y1="${y.toFixed(2)}" x2="${width - pad.right}" y2="${y.toFixed(2)}" stroke="#1b242e" stroke-width="1"/>`;
    grid += `<text x="${pad.left - 12}" y="${(y + 4).toFixed(2)}" text-anchor="end" font-size="10.5" fill="#6b7a87">${esc(compactMoney(value))}</text>`;
  }

  let bars = '';
  data.forEach((entry, index) => {
    const expenseTotals = categoryTotals(entry.list.filter((transaction) => transaction.type === 'expense'));
    const topTotals = expenseTotals.filter((item) => topIds.has(item.category));
    const topSum = topTotals.reduce((sum, item) => sum + item.total, 0);
    const expenseTotal = sumAmounts(entry.list.filter((transaction) => transaction.type === 'expense'));
    const otherTotal = expenseTotal - topSum;
    const allExpenseCount = entry.list.filter((transaction) => transaction.type === 'expense').length;
    const topCount = topTotals.reduce((sum, item) => sum + item.count, 0);

    const segments = topTotals.map((item) => ({
      name: categoryName(item.category),
      total: item.total,
      count: item.count,
      color: categoryColor(item.category),
    }));

    if (otherTotal > 0.001) {
      segments.push({
        name: 'Other',
        total: otherTotal,
        count: Math.max(0, allExpenseCount - topCount),
        color: '#64748B',
      });
    }

    let cumulative = 0;
    segments.forEach((segment, segmentIndex) => {
      const segmentHeight = (segment.total / maxValue) * plotHeight;
      const y = baseline - cumulative - segmentHeight;
      const x = pad.left + slot * index + (slot - barWidth) / 2;
      bars += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${Math.max(0.5, segmentHeight).toFixed(2)}"
        rx="${segmentIndex === segments.length - 1 ? 3 : 0}" fill="${esc(segment.color)}">
        <title>${esc(`${formatMonthLabel(entry.key)} — ${segment.name}: ${money(segment.total)} (${segment.count} ${segment.count === 1 ? 'transaction' : 'transactions'})`)}</title>
      </rect>`;
      cumulative += segment.total;
    });
  });

  const incomePoints = data.map((entry, index) => ({
    x: pad.left + slot * index + slot / 2,
    y: baseline - (entry.summary.income / maxValue) * plotHeight,
  }));
  const hasIncome = data.some((entry) => entry.summary.income > 0);
  let line = '';
  if (hasIncome) {
    line += `<polyline points="${incomePoints.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ')}"
      fill="none" stroke="#e0eef2" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    line += incomePoints.map((point, index) => `
      <circle cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="3.2" fill="#e0eef2" stroke="#040405" stroke-width="1.5">
        <title>${esc(`${formatMonthLabel(data[index].key)} — Income: ${money(data[index].summary.income)}`)}</title>
      </circle>`).join('');
  }

  const labels = data.map((entry, index) => {
    const date = parseMonthKey(entry.key);
    const label = `${date.toLocaleDateString(undefined, { month: 'short' })} '${String(date.getFullYear()).slice(-2)}`;
    const x = pad.left + slot * index + slot / 2;
    return `<text x="${x.toFixed(2)}" y="${height - 16}" text-anchor="middle" font-size="11" fill="#6b7a87">${esc(label)}</text>`;
  }).join('');

  const legendItems = topEntries.map((entry) => {
    const category = categoryById(entry.category);
    return `<span class="legend-item"><span class="legend-dot" style="background:${esc(category.color)}"></span>${esc(category.name)}</span>`;
  });
  const totalExpenses = data.reduce((sum, entry) => sum + sumAmounts(entry.list.filter((transaction) => transaction.type === 'expense')), 0);
  const topSum = topEntries.reduce((sum, entry) => sum + entry.total, 0);
  if (totalExpenses - topSum > 0.001) {
    legendItems.push('<span class="legend-item"><span class="legend-dot" style="background:#64748B"></span>Other</span>');
  }
  if (hasIncome) {
    legendItems.push('<span class="legend-item"><span class="legend-line"></span>Income</span>');
  }
  $('#cashflow-legend').innerHTML = legendItems.join('');

  host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img"
    aria-label="Cash flow for the last six months. Stacked bars show spending by category; the line shows income.">
    ${grid}
    ${bars}
    ${line}
    ${labels}
  </svg>`;
}

function renderGauge() {
  const host = $('#category-gauge');
  const expenses = transactionsInMonth(state.month).filter((transaction) => transaction.type === 'expense');
  const totals = categoryTotals(expenses);
  const total = sumAmounts(expenses);

  if (!total) {
    host.innerHTML = emptyStateHTML({
      icon: 'tag',
      title: 'No spending yet',
      message: 'Add an expense to see your top category for this month.',
      actionLabel: 'Add transaction',
      actionAction: 'add',
    });
    return;
  }

  const top = totals[0];
  const share = top.total / total;
  const percent = Math.round(share * 100);
  const endAngle = 180 - 180 * share;
  const radius = 132;
  const endX = 160 + radius * Math.cos((endAngle * Math.PI) / 180);
  const endY = 180 + radius * Math.sin((endAngle * Math.PI) / 180);
  const arc = share > 0
    ? `<path d="M 28 180 A ${radius} ${radius} 0 0 1 ${endX.toFixed(2)} ${endY.toFixed(2)}"
        fill="none" stroke="${esc(top.color)}" stroke-width="20" stroke-linecap="round"/>`
    : '';

  const rows = totals.slice(0, 3).map((entry) => {
    const category = categoryById(entry.category);
    return `<button type="button" class="gauge-row" data-category="${esc(category.id)}">
      <span class="cat-dot" style="background:${esc(category.color)}"></span>
      <span class="gauge-name">${esc(category.name)}</span>
      <span class="gauge-amount">${money(entry.total)}</span>
      <span class="gauge-share">${Math.round((entry.total / total) * 100)}% · ${entry.count} ${entry.count === 1 ? 'expense' : 'expenses'}</span>
      <span class="gauge-bar"><span style="width:${Math.max(2, (entry.total / totals[0].total) * 100).toFixed(1)}%;background:${esc(category.color)}"></span></span>
    </button>`;
  }).join('');

  host.innerHTML = `<svg viewBox="0 0 320 210" role="img"
    aria-label="Top spending: ${esc(top.name)}, ${money(top.total)}, ${percent}% of this month's expenses">
    <path d="M 28 180 A ${radius} ${radius} 0 0 1 292 180" fill="none" stroke="#18202a" stroke-width="20" stroke-linecap="round"/>
    ${arc}
    <text x="160" y="132" text-anchor="middle" fill="#e0eef2" font-size="34" font-weight="700">${percent}%</text>
    <text x="160" y="154" text-anchor="middle" fill="#8c9aa6" font-size="11.5">${esc(truncate(top.name, 24))}</text>
    <text x="160" y="172" text-anchor="middle" fill="#5d6b77" font-size="10.5">of spending this month</text>
  </svg>
  <div class="gauge-list">${rows}</div>`;
}

function renderGoal() {
  const goal = state.settings.goal;
  const pill = $('#goal-pill');
  const host = $('#goal-content');

  if (!goal || goal.target <= 0) {
    pill.textContent = 'No goal';
    host.innerHTML = emptyStateHTML({
      icon: 'target',
      title: 'No savings goal yet',
      message: 'Set a goal to track progress toward something that matters.',
      actionLabel: 'Set a goal',
      actionAction: 'edit-goal',
    });
    return;
  }

  const percent = Math.min(100, (goal.saved / goal.target) * 100);
  const remaining = Math.max(0, goal.target - goal.saved);
  const reached = goal.saved >= goal.target;
  pill.textContent = reached ? 'Reached' : 'In progress';

  host.innerHTML = `
    <div class="goal-amount">${money(goal.saved)} <span>of ${money(goal.target)}</span></div>
    <div class="progress" role="progressbar" aria-valuenow="${Math.round(percent)}" aria-valuemin="0" aria-valuemax="100">
      <span style="width:${percent}%"></span>
    </div>
    <div class="goal-meta"><span><strong>${Math.round(percent)}%</strong> saved</span><span>${reached ? 'Goal reached' : `${money(remaining)} to go`}</span></div>
    <button type="button" class="btn btn-ghost btn-sm" data-action="edit-goal">Edit goal</button>
  `;
}

function renderBudget() {
  const budget = state.settings.budget;
  const pill = $('#budget-pill');
  const host = $('#budget-content');

  if (!budget) {
    pill.textContent = 'No budget';
    host.innerHTML = emptyStateHTML({
      icon: 'wallet',
      title: 'No budget set',
      message: 'Set a monthly limit to see how much you have left.',
      actionLabel: 'Set budget',
      actionAction: 'set-budget',
    });
    return;
  }

  const spent = sumAmounts(transactionsInMonth(state.month).filter((transaction) => transaction.type === 'expense'));
  const percent = (spent / budget) * 100;
  const remaining = budget - spent;
  pill.textContent = percent > 100 ? 'Over budget' : percent >= 90 ? 'Almost there' : 'On track';

  host.innerHTML = `
    <div class="budget-amount">${money(spent)} <span>of ${money(budget)}</span></div>
    <div class="progress"><span style="width:${Math.min(100, percent)}%;${percent > 100 ? 'background:linear-gradient(90deg,#e0a6b0,#ab6073);' : ''}"></span></div>
    <div class="budget-meta">
      <span><strong>${percent > 100 ? `${money(-remaining)} over` : `${money(remaining)} left`}</strong></span>
      <span>${Math.round(percent)}% used</span>
    </div>
  `;
}

function renderDashboard() {
  const key = state.month;
  const list = transactionsInMonth(key);
  const previousKey = shiftMonth(key, -1);
  const previousList = transactionsInMonth(previousKey);
  const total = summarize(list);
  const previous = summarize(previousList);
  const all = summarize(state.transactions);

  $('#balance-value').textContent = money(all.net);
  if (state.transactions.length === 0) {
    $('#balance-change').textContent = 'No transactions yet';
  } else {
    const change = total.net - previous.net;
    $('#balance-change').textContent = change === 0
      ? `No change vs ${formatMonthLabel(previousKey)}`
      : `${change > 0 ? 'Up' : 'Down'} ${money(Math.abs(change))} vs ${formatMonthLabel(previousKey)}`;
  }

  $('#income-value').textContent = money(total.income);
  $('#expense-value').textContent = money(total.expenses);
  $('#income-change').innerHTML = incomeChangeFoot(total.income, previous.income);
  $('#expense-change').innerHTML = expenseChangeFoot(total.expenses, previous.expenses);

  if (total.income > 0) {
    const rate = (total.net / total.income) * 100;
    $('#savings-value').textContent = `${rate.toFixed(1)}%`;
    $('#savings-change').textContent = total.net >= 0
      ? `${money(total.net)} saved this month`
      : `${money(-total.net)} above spending`;
  } else {
    $('#savings-value').textContent = '—';
    $('#savings-change').textContent = 'No income this month';
  }

  renderCashflowChart();
  renderGauge();
  renderGoal();
  renderBudget();

  updateDashTabs();

  const recent = state.transactions
    .filter((transaction) => transaction.date.startsWith(`${key}-`))
    .filter((transaction) => state.dashType === 'all' || transaction.type === state.dashType)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .slice(0, 6);
  const host = $('#dashboard-transactions');

  if (recent.length) {
    host.innerHTML = recent.map((transaction) => txRowHTML(transaction, true)).join('');
  } else if (state.transactions.some((transaction) => transaction.date.startsWith(`${key}-`))) {
    host.innerHTML = emptyStateHTML({
      icon: 'search',
      title: 'Nothing in this view',
      message: 'Try another filter or add a transaction for this month.',
      actionLabel: 'Clear filters',
      actionAction: 'clear-dash-filters',
    });
  } else {
    host.innerHTML = emptyStateHTML({
      icon: 'receipt',
      title: 'No activity yet',
      message: `Add a transaction for ${formatMonthLabel(key)} and it will appear here.`,
      actionLabel: 'Add transaction',
      actionAction: 'add',
    });
  }
}

/* ------------------------------------------------------------------ */
/*  Transactions page                                                  */
/* ------------------------------------------------------------------ */

function updateTxTabs() {
  $$('#tx-type-tabs button').forEach((button) => {
    const active = button.dataset.txType === state.txType;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function updateDashTabs() {
  $$('#dash-type-tabs button').forEach((button) => {
    const active = button.dataset.dashType === state.dashType;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function renderTransactions() {
  const list = getFilteredTransactions();
  const income = sumAmounts(list.filter((transaction) => transaction.type === 'income'));
  const expenses = sumAmounts(list.filter((transaction) => transaction.type === 'expense'));
  const incomeCount = list.filter((transaction) => transaction.type === 'income').length;
  const expenseCount = list.filter((transaction) => transaction.type === 'expense').length;

  $('#tx-summary').innerHTML = `
    <div class="summary-card income">
      <div class="summary-label">Income</div>
      <div class="summary-value">${money(income)}</div>
      <div class="summary-foot">${incomeCount} income ${incomeCount === 1 ? 'transaction' : 'transactions'}</div>
    </div>
    <div class="summary-card expense">
      <div class="summary-label">Expenses</div>
      <div class="summary-value">${money(expenses)}</div>
      <div class="summary-foot">${expenseCount} expense ${expenseCount === 1 ? 'transaction' : 'transactions'}</div>
    </div>
    <div class="summary-card net">
      <div class="summary-label">Net</div>
      <div class="summary-value">${money(income - expenses)}</div>
      <div class="summary-foot">Income minus expenses</div>
    </div>
  `;

  $('#tx-count').textContent = `${list.length} ${list.length === 1 ? 'transaction' : 'transactions'}`;
  const sorted = list.slice().sort((a, b) => a.date.localeCompare(b.date));
  $('#tx-range').textContent = list.length > 1
    ? `${formatDate(sorted[0].date, { day: '2-digit', month: 'short', year: 'numeric' })} – ${formatDate(sorted[sorted.length - 1].date, { day: '2-digit', month: 'short', year: 'numeric' })}`
    : list.length
      ? formatDate(sorted[0].date, { day: '2-digit', month: 'short', year: 'numeric' })
      : '';

  const hasFilters = state.query !== '' || state.categoryFilter !== 'all' || state.txType !== 'all';
  $('#clear-filters').hidden = !hasFilters;

  const listHost = $('#transactions-list');
  const emptyHost = $('#transactions-empty');

  if (!list.length) {
    listHost.innerHTML = '';
    emptyHost.hidden = false;
    if (state.transactions.length === 0) {
      emptyHost.innerHTML = emptyStateHTML({
        icon: 'inbox',
        title: 'No transactions yet',
        message: 'Add your first income or expense and it will show up here.',
        actionLabel: 'Add transaction',
        actionAction: 'add',
      });
    } else if (hasFilters) {
      emptyHost.innerHTML = emptyStateHTML({
        icon: 'search',
        title: 'No matching transactions',
        message: 'Try a different search term, type or category, or clear your filters.',
        actionLabel: 'Clear filters',
        actionAction: 'clear-filters',
      });
    } else {
      emptyHost.innerHTML = emptyStateHTML({
        icon: 'inbox',
        title: 'Nothing to show',
        message: 'No transactions match the current view.',
      });
    }
  } else {
    emptyHost.hidden = true;
    listHost.innerHTML = list.map((transaction) => txRowHTML(transaction, true)).join('');
  }

  updateTxTabs();
}

/* ------------------------------------------------------------------ */
/*  Reports                                                            */
/* ------------------------------------------------------------------ */

function renderHighlights(list) {
  const host = $('#report-highlights');

  if (!list.length) {
    host.innerHTML = emptyStateHTML({
      icon: 'chart',
      title: 'No report yet',
      message: 'Add some transactions for this month to see highlights and a daily breakdown.',
      actionLabel: 'Add transaction',
      actionAction: 'add',
    });
    return;
  }

  const expenses = list.filter((transaction) => transaction.type === 'expense');
  const incomes = list.filter((transaction) => transaction.type === 'income');
  const biggestExpense = expenses.slice().sort((a, b) => b.amount - a.amount)[0];
  const biggestIncome = incomes.slice().sort((a, b) => b.amount - a.amount)[0];

  const byDay = new Map();
  for (const transaction of list) {
    const current = byDay.get(transaction.date) || { income: 0, expenses: 0, count: 0 };
    if (transaction.type === 'income') current.income += transaction.amount;
    else current.expenses += transaction.amount;
    current.count += 1;
    byDay.set(transaction.date, current);
  }
  const bestDay = Array.from(byDay.entries())
    .sort((a, b) => (b[1].income - b[1].expenses) - (a[1].income - a[1].expenses))[0];

  const items = [];

  if (biggestExpense) {
    items.push({
      icon: 'tag',
      title: `Biggest expense: ${money(biggestExpense.amount)}`,
      text: `${esc(categoryName(biggestExpense.category))} · ${esc(formatDate(biggestExpense.date, { day: '2-digit', month: 'short', year: 'numeric' }))}${biggestExpense.note ? ` · ${esc(truncate(biggestExpense.note, 40))}` : ''}`,
    });
  } else {
    items.push({
      icon: 'tag',
      title: 'No expenses this month',
      text: 'Add an expense to see your biggest spending.',
    });
  }

  if (biggestIncome) {
    items.push({
      icon: 'wallet',
      title: `Largest income: ${money(biggestIncome.amount)}`,
      text: `${esc(categoryName(biggestIncome.category))} · ${esc(formatDate(biggestIncome.date, { day: '2-digit', month: 'short', year: 'numeric' }))}`,
    });
  } else {
    items.push({
      icon: 'wallet',
      title: 'No income this month',
      text: 'Add income to see your largest source.',
    });
  }

  items.push({
    icon: 'chart',
    title: `Best day: ${money(bestDay[1].income - bestDay[1].expenses)} net`,
    text: `${esc(formatDate(bestDay[0], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }))} · ${bestDay[1].count} ${bestDay[1].count === 1 ? 'transaction' : 'transactions'}`,
  });

  host.innerHTML = items.map((item) => `
    <div class="highlight">
      <div class="highlight-icon">${iconSVG(item.icon)}</div>
      <div><strong>${item.title}</strong><span>${item.text}</span></div>
    </div>
  `).join('');
}

function renderDaily(list, key) {
  const host = $('#report-daily');
  const subtitle = $('#report-daily-subtitle');

  if (!list.length) {
    subtitle.textContent = formatMonthLabel(key);
    host.innerHTML = emptyStateHTML({
      icon: 'chart',
      title: 'No daily breakdown',
      message: 'Transactions for this month will appear here.',
    });
    return;
  }

  const byDay = new Map();
  for (const transaction of list) {
    const current = byDay.get(transaction.date) || { income: 0, expenses: 0, count: 0 };
    if (transaction.type === 'income') current.income += transaction.amount;
    else current.expenses += transaction.amount;
    current.count += 1;
    byDay.set(transaction.date, current);
  }

  const rows = Array.from(byDay.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, entry]) => {
      const dayName = dateFromISO(date).toLocaleDateString(undefined, { weekday: 'long' });
      const net = entry.income - entry.expenses;
      return `<tr>
        <td>${esc(formatDate(date, { day: '2-digit', month: 'short', year: 'numeric' }))}</td>
        <td>${esc(dayName)}</td>
        <td class="table-num">${money(entry.income)}</td>
        <td class="table-num">${money(entry.expenses)}</td>
        <td class="table-num" style="color:${net >= 0 ? 'var(--sky-light)' : 'var(--rose-light)'}">${money(net)}</td>
      </tr>`;
    }).join('');

  const income = sumAmounts(list.filter((transaction) => transaction.type === 'income'));
  const expenses = sumAmounts(list.filter((transaction) => transaction.type === 'expense'));
  subtitle.textContent = `${byDay.size} of ${daysInMonth(key)} days with activity`;

  host.innerHTML = `<table>
    <thead>
      <tr>
        <th scope="col">Date</th>
        <th scope="col">Day</th>
        <th scope="col" class="table-num">Income</th>
        <th scope="col" class="table-num">Expenses</th>
        <th scope="col" class="table-num">Net</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot><tr class="table-foot"><td colspan="4">Total</td><td class="table-num">${money(income - expenses)}</td></tr></tfoot>
  </table>`;
}

function renderReports() {
  const key = state.month;
  const list = transactionsInMonth(key);
  const previousKey = shiftMonth(key, -1);
  const previousList = transactionsInMonth(previousKey);
  const total = summarize(list);
  const previous = summarize(previousList);

  $('#report-income').textContent = money(total.income);
  $('#report-expenses').textContent = money(total.expenses);
  $('#report-net').textContent = money(total.net);
  $('#report-income-change').innerHTML = incomeChangeFoot(total.income, previous.income);
  $('#report-expenses-change').innerHTML = expenseChangeFoot(total.expenses, previous.expenses);
  $('#report-net-change').innerHTML = netChangeFoot(total.net, previous.net);

  if (total.income > 0) {
    $('#report-savings').textContent = `${((total.net / total.income) * 100).toFixed(1)}%`;
  } else {
    $('#report-savings').textContent = '—';
  }
  $('#report-savings-change').innerHTML = savingsChangeFoot(total, previous);

  renderBreakdownList($('#report-expense-categories'), list, 'expense');
  renderBreakdownList($('#report-income-categories'), list, 'income');
  renderHighlights(list);
  renderDaily(list, key);
}

/* ------------------------------------------------------------------ */
/*  Settings                                                           */
/* ------------------------------------------------------------------ */

function populateCategoryFilter() {
  if (!state.settings.categories.some((category) => category.id === state.categoryFilter)) {
    state.categoryFilter = 'all';
  }
  const select = $('#filter-category');
  select.innerHTML = '<option value="all">All categories</option>'
    + state.settings.categories.map((category) => `<option value="${esc(category.id)}">${esc(category.name)}</option>`).join('');
  select.value = state.categoryFilter;
}

function renderSettings() {
  $('#set-currency').value = state.settings.currency;
  $('#budget-prefix').textContent = CURRENCY_SYMBOL[state.settings.currency] || '₹';

  const budgetInput = $('#set-budget');
  if (document.activeElement !== budgetInput) {
    budgetInput.value = state.settings.budget ? String(state.settings.budget) : '';
  }

  const goal = state.settings.goal;
  const nameInput = $('#goal-name');
  const targetInput = $('#goal-target');
  const savedInput = $('#goal-saved');
  if (document.activeElement !== nameInput) nameInput.value = goal ? goal.name : '';
  if (document.activeElement !== targetInput) targetInput.value = goal ? String(goal.target) : '';
  if (document.activeElement !== savedInput) savedInput.value = goal ? String(goal.saved) : '';

  populateCategoryFilter();

  const used = new Map();
  for (const transaction of state.transactions) {
    used.set(transaction.category, (used.get(transaction.category) || 0) + 1);
  }

  const incomeCount = state.settings.categories.filter((category) => category.type === 'income').length;
  const expenseCount = state.settings.categories.length - incomeCount;

  $('#category-manager').innerHTML = state.settings.categories.map((category) => {
    const count = used.get(category.id) || 0;
    return `<div class="manager-item">
      <span class="cat-dot" style="background:${esc(category.color)}"></span>
      <span class="manager-name">${esc(category.name)}</span>
      <span class="type-badge ${category.type}">${category.type === 'income' ? 'Income' : 'Expense'}</span>
      <span class="count-chip">${count} ${count === 1 ? 'tx' : 'txs'}</span>
      <button type="button" class="icon-btn danger" data-delete-category="${esc(category.id)}"
        aria-label="Remove ${esc(category.name)}" ${count ? 'disabled title="Reassign or delete these transactions first"' : ''}>${iconSVG('trash')}</button>
    </div>`;
  }).join('');

  $('#category-hint').textContent = `${state.settings.categories.length} categories · ${incomeCount} income · ${expenseCount} expense. Remove ones you don't use.`;
}

/* ------------------------------------------------------------------ */
/*  Chrome / navigation                                                */
/* ------------------------------------------------------------------ */

function updateChrome() {
  const meta = VIEW_META[state.view] || VIEW_META.dashboard;

  $$('.nav-link').forEach((link) => {
    const active = link.dataset.view === state.view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  $$('.view-panel').forEach((panel) => {
    panel.hidden = panel.dataset.viewPanel !== state.view;
  });

  $('#view-title').textContent = meta.title;
  $('#view-subtitle').textContent = meta.subtitle();
  document.title = meta.documentTitle();

  const showMonthNav = state.view === 'dashboard' || state.view === 'reports';
  $('#month-nav').hidden = !showMonthNav;
  $('#export-csv-btn').hidden = !showMonthNav;

  if (showMonthNav) {
    $('#month-title').textContent = formatMonthLabel(state.month);
    $('#month-range').textContent = monthRangeLabel(state.month);
    $('#this-month-btn').hidden = state.month === currentMonthKey();
  }
}

function goTo(view) {
  if (state.view === view) {
    route();
    return;
  }
  location.hash = view;
}

function route() {
  if (!state.ready) return;
  const hash = location.hash.replace('#', '');
  state.view = VIEWS.includes(hash) ? hash : 'dashboard';
  updateChrome();
  renderDashboard();
  renderTransactions();
  renderReports();
  if (state.view === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

function goToSettingsAndFocus(id) {
  goTo('settings');
  setTimeout(() => {
    const element = document.getElementById(id);
    if (element) {
      element.focus();
      element.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, 80);
}

/* ------------------------------------------------------------------ */
/*  Transaction dialog                                                 */
/* ------------------------------------------------------------------ */

const transactionDialog = $('#transaction-dialog');
const transactionForm = $('#transaction-form');

function showFormError(message) {
  const error = $('#form-error');
  error.textContent = message;
  error.hidden = false;
}

function clearFormError() {
  const error = $('#form-error');
  error.textContent = '';
  error.hidden = true;
}

function fillCategoryOptions(selected, type) {
  const select = $('#category-input');
  const categories = state.settings.categories.filter((category) => category.type === type);
  const list = categories.length ? categories : state.settings.categories;

  select.innerHTML = list.map((category) => `<option value="${esc(category.id)}">${esc(category.name)}</option>`).join('');

  let found = false;
  for (const option of select.options) {
    if (option.value === selected) {
      select.value = selected;
      found = true;
      break;
    }
  }
  if (!found) select.value = select.options[0] ? select.options[0].value : '';
}

function setDialogType(type, selected) {
  state.dialogType = type;
  $$('#type-toggle button').forEach((button) => {
    const active = button.dataset.dialogType === type;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  fillCategoryOptions(selected, type);
  $('#amount-prefix').textContent = CURRENCY_SYMBOL[state.settings.currency] || '₹';
  $('#submit-btn').textContent = state.editingId
    ? 'Save changes'
    : (type === 'income' ? 'Add income' : 'Add transaction');
}

function openTransactionDialog(transaction = null, options = {}) {
  transactionForm.reset();
  resetVoiceInput();
  clearFormError();

  state.editingId = transaction ? transaction.id : null;
  const type = options.type || (transaction ? transaction.type : 'expense');
  const note = options.note !== undefined ? options.note : (transaction ? transaction.note : '');

  $('#dialog-title').textContent = options.title || (transaction ? 'Edit transaction' : 'Add transaction');
  $('#dialog-sub').textContent = transaction
    ? 'Update the details of this transaction.'
    : (options.title === 'Quick transfer'
      ? 'Send money quickly. It will be recorded as an expense.'
      : 'Record what came in or went out.');

  $('#date-input').value = transaction ? transaction.date : todayISO();
  $('#amount-input').value = transaction ? String(transaction.amount) : '';
  $('#note-input').value = note;

  setDialogType(type, transaction ? transaction.category : '');
  $('#submit-btn').textContent = transaction ? 'Save changes' : (type === 'income' ? 'Add income' : 'Add transaction');

  transactionDialog.showModal();
  setTimeout(() => $('#amount-input').focus(), 30);
}

function closeTransactionDialog() {
  if (transactionDialog.open) transactionDialog.close();
}

/* ------------------------------------------------------------------ */
/*  Voice input                                                        */
/* ------------------------------------------------------------------ */

const voiceButton = $('#voice-btn');
const voicePanel = $('#voice-panel');
const voiceTranscript = $('#voice-transcript');
const voiceStatusText = $('#voice-status-text');
const voiceTimer = $('#voice-timer');
const voiceError = $('#voice-error');
const voiceStop = $('#voice-stop');
const voiceClose = $('#voice-close');
const voiceHint = $('#voice-hint');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceSupported = typeof SpeechRecognition === 'function';

let voiceRecognition = null;
let voiceListening = false;
let voiceFinalTranscript = '';
let voiceStartedAt = 0;
let voiceTimerId = null;

const VOICE_MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
  september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

const VOICE_NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const VOICE_MULTIPLIERS = { thousand: 1000, lakh: 100000, crore: 10000000 };

const VOICE_CATEGORY_ALIASES = {
  food: ['food', 'dining', 'restaurant', 'restaurants', 'dinner', 'lunch', 'cafeteria', 'coffee', 'snack', 'snacks', 'drinks', 'drink'],
  groceries: ['grocery', 'groceries', 'vegetable', 'vegetables', 'produce', 'supermarket', 'mart', 'bakery', 'fruit', 'fruits', 'veggie', 'veggies'],
  transport: ['transport', 'taxi', 'uber', 'ola', 'metro', 'bus', 'fuel', 'petrol', 'diesel', 'fare', 'commute', 'auto'],
  shopping: ['shopping', 'shoe', 'shoes', 'clothes', 'clothing', 'electronics', 'headphone', 'headphones', 'gadget', 'gadgets', 'purchase', 'purchases', 'buy', 'bought'],
  bills: ['bills', 'bill', 'rent', 'utilities', 'utility', 'electricity', 'wifi', 'internet', 'recharge', 'recharges', 'water', 'gas', 'maintenance'],
  health: ['health', 'hospital', 'medicine', 'pharmacy', 'doctor', 'clinic', 'gym', 'fitness'],
  entertainment: ['entertainment', 'movie', 'movies', 'concert', 'game', 'games', 'streaming', 'party', 'music'],
  education: ['education', 'school', 'college', 'course', 'courses', 'books', 'book', 'tuition', 'class', 'classes'],
  subscriptions: ['subscription', 'subscriptions', 'netflix', 'spotify', 'youtube', 'prime', 'membership'],
  other: ['other', 'miscellaneous', 'misc', 'general'],
  salary: ['salary', 'wage', 'wages', 'paycheck', 'pay slip', 'bonus', 'allowance'],
  freelance: ['freelance', 'project', 'client', 'design', 'consulting', 'contract'],
  investments: ['investments', 'investment', 'stock', 'stocks', 'mutual fund', 'dividend', 'returns'],
  'other-income': ['other income', 'side income', 'gift', 'interest', 'refund'],
};

function voiceLabel() {
  return voiceButton ? voiceButton.querySelector('span') : null;
}

function setVoiceTranscript(text) {
  if (voiceTranscript) voiceTranscript.textContent = text || 'Tap the mic and say what you spent.';
}

function setVoiceStatus(text) {
  if (voiceStatusText) voiceStatusText.textContent = text;
}

function showVoiceError(message) {
  if (!voiceError) return;
  voiceError.textContent = message;
  voiceError.hidden = false;
}

function clearVoiceError() {
  if (!voiceError) return;
  voiceError.textContent = '';
  voiceError.hidden = true;
}

function updateVoiceTimer() {
  if (!voiceTimer) return;
  const elapsed = Math.max(0, Math.floor((Date.now() - voiceStartedAt) / 1000));
  voiceTimer.textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
}

function stopVoiceTimer() {
  if (voiceTimerId) {
    clearInterval(voiceTimerId);
    voiceTimerId = null;
  }
}

function setVoiceListeningUI(listening) {
  if (!voiceButton) return;
  voiceButton.classList.toggle('listening', listening);
  voiceButton.setAttribute('aria-pressed', String(listening));

  const label = voiceLabel();
  if (label) label.textContent = listening ? 'Stop listening' : 'Voice input';

  if (voiceStop) voiceStop.disabled = !listening;

  if (voicePanel) {
    voicePanel.hidden = !listening && !voiceFinalTranscript.trim();
    voicePanel.classList.toggle('is-listening', listening);
  }

  if (listening) {
    setVoiceStatus('Listening…');
    updateVoiceTimer();
  } else {
    stopVoiceTimer();
    if (voiceFinalTranscript.trim()) setVoiceStatus('Voice captured');
  }
}

function startVoiceInput() {
  if (voiceListening) {
    stopVoiceInput();
    return;
  }

  if (!voiceSupported) {
    showVoiceError('Voice input isn’t supported in this browser. Try Chrome or Edge, or type the details.');
    return;
  }

  clearVoiceError();
  voiceFinalTranscript = '';
  setVoiceTranscript('');
  if (voicePanel) voicePanel.hidden = false;
  voiceStartedAt = Date.now();
  voiceListening = true;
  setVoiceListeningUI(true);
  setVoiceStatus('Listening… speak the amount, category and date.');
  voiceTimerId = setInterval(updateVoiceTimer, 200);

  try {
    voiceRecognition = new SpeechRecognition();
    const recognition = voiceRecognition;
    recognition.lang = state.settings.currency === 'INR' ? 'en-IN' : (navigator.language || 'en-US');
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) final += `${result[0].transcript} `;
        else interim += result[0].transcript;
      }
      if (final.trim()) voiceFinalTranscript += final;
      setVoiceTranscript((voiceFinalTranscript + interim).trim());
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted') return;
      voiceListening = false;
      stopVoiceTimer();
      setVoiceListeningUI(false);
      const messages = {
        'not-allowed': 'Microphone access was blocked. Allow it in your browser settings and try again.',
        'service-not-allowed': 'Speech recognition is blocked in this browser.',
        'no-speech': 'Didn’t catch any speech. Try again or type the details.',
        'audio-capture': 'No microphone was found.',
        'network': 'Speech recognition needs a network connection. Try again.',
      };
      const transcript = voiceFinalTranscript.trim();
      if (transcript) applyVoiceTranscript(transcript);
      setVoiceStatus('Voice input ready');
      showVoiceError(messages[event.error] || 'Voice input couldn’t start. Try again or type the details.');
    };

    recognition.onend = () => {
      if (!voiceListening) return;
      voiceListening = false;
      stopVoiceTimer();
      setVoiceListeningUI(false);
      const transcript = voiceFinalTranscript.trim();
      if (transcript) {
        applyVoiceTranscript(transcript);
        setVoiceStatus('Voice captured. Check the fields, then add the transaction.');
      } else {
        setVoiceStatus('No speech detected. Try again or type the details.');
      }
    };

    recognition.start();
  } catch (error) {
    voiceListening = false;
    stopVoiceTimer();
    setVoiceListeningUI(false);
    const transcript = voiceFinalTranscript.trim();
    if (transcript) applyVoiceTranscript(transcript);
    setVoiceStatus('Voice input ready');
    showVoiceError('Couldn’t start voice input. Check the microphone and try again.');
  }
}

function stopVoiceInput() {
  if (!voiceListening) return;
  voiceListening = false;
  stopVoiceTimer();
  try {
    if (voiceRecognition) voiceRecognition.stop();
  } catch (error) {
    /* The transcript is still usable. */
  }

  const transcript = voiceFinalTranscript.trim();
  setVoiceListeningUI(false);
  if (transcript) {
    applyVoiceTranscript(transcript);
    setVoiceStatus('Voice captured. Check the fields, then add the transaction.');
  } else {
    setVoiceStatus('No speech detected. Try again or type the details.');
  }
}

function resetVoiceInput() {
  voiceListening = false;
  stopVoiceTimer();
  try {
    if (voiceRecognition) voiceRecognition.abort();
  } catch (error) {
    /* Ignore. */
  }

  voiceFinalTranscript = '';
  if (voiceButton) {
    voiceButton.classList.remove('listening');
    voiceButton.setAttribute('aria-pressed', 'false');
  }
  const label = voiceLabel();
  if (label) label.textContent = 'Voice input';
  if (voiceStop) voiceStop.disabled = true;
  if (voicePanel) {
    voicePanel.hidden = true;
    voicePanel.classList.remove('is-listening');
  }
  setVoiceTranscript('');
  setVoiceStatus('Voice input ready');
  clearVoiceError();
  if (voiceTimer) voiceTimer.textContent = '00:00';
}

function finalizeVoiceInput() {
  if (!voiceListening) return;
  stopVoiceInput();
}

function applyVoiceTranscript(transcript) {
  const parsed = parseVoiceTranscript(transcript);
  if (!parsed) return false;

  if (parsed.type && parsed.type !== state.dialogType) {
    setDialogType(parsed.type, parsed.categoryId || '');
  } else if (parsed.categoryId) {
    const select = $('#category-input');
    if (Array.from(select.options).some((option) => option.value === parsed.categoryId)) {
      select.value = parsed.categoryId;
    }
  }

  if (parsed.amount) $('#amount-input').value = String(parsed.amount);
  if (parsed.date) $('#date-input').value = parsed.date;
  if (parsed.note) $('#note-input').value = parsed.note.slice(0, 120);

  if (!parsed.amount) showVoiceError('No amount detected. Add the amount and try again.');
  return true;
}

function voiceISO(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseVoiceDate(text) {
  const lower = String(text || '').toLowerCase();
  const now = new Date();
  const build = (year, monthIndex, day) => {
    const date = new Date(year, monthIndex, day);
    if (Number.isNaN(date.getTime())) return null;
    if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return null;
    return voiceISO(date);
  };

  if (/\btoday\b/.test(lower)) return voiceISO(now);
  if (/\byesterday\b/.test(lower)) return voiceISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (/\btomorrow\b/.test(lower)) return voiceISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  let match = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s*(20\d{2}))?\b/);
  if (match) {
    const year = match[3] ? Number(match[3]) : now.getFullYear();
    return build(year, VOICE_MONTHS[match[2]], Number(match[1]));
  }

  match = lower.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s*(20\d{2}))?\b/);
  if (match) {
    const year = match[3] ? Number(match[3]) : now.getFullYear();
    return build(year, VOICE_MONTHS[match[1]], Number(match[2]));
  }

  match = lower.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (match) {
    let day = Number(match[1]);
    let month = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    if (month > 12 && day <= 12) {
      const swap = day;
      day = month;
      month = swap;
    }
    return build(year, month - 1, day);
  }

  match = lower.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (match) return build(Number(match[1]), Number(match[2]) - 1, Number(match[3]));

  return null;
}

function wordsToNumber(phrase) {
  const words = String(phrase || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let seen = false;

  for (const word of words) {
    if (Object.prototype.hasOwnProperty.call(VOICE_NUMBER_WORDS, word)) {
      current += VOICE_NUMBER_WORDS[word];
      seen = true;
    } else if (word === 'hundred') {
      current = (current || 1) * 100;
      seen = true;
    } else if (Object.prototype.hasOwnProperty.call(VOICE_MULTIPLIERS, word)) {
      total += (current || 1) * VOICE_MULTIPLIERS[word];
      current = 0;
      seen = true;
    } else if (word === 'and') {
      continue;
    } else if (seen) {
      break;
    }
  }

  return seen ? round2(total + current) : null;
}

function extractVoiceAmount(text) {
  const withoutDates = String(text || '')
    .replace(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s*(?:20\d{2}))?\b/gi, ' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?(?:\s*(?:20\d{2}))?\b/gi, ' ')
    .replace(/\b\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}\b/g, ' ')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b20\d{2}\b/g, ' ');

  const direct = withoutDates.match(/(?:(?:rs\.?|rupees?|₹|usd|\$|eur|€|gbp|£)\s*)?(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?\s*(?:rupees?|rs\.?|₹|usd|\$|eur|€|gbp|£)?/i);
  if (direct) {
    const amount = round2(Number(direct[1].replace(/,/g, '')));
    if (Number.isFinite(amount) && amount > 0) return amount;
  }

  const phrase = withoutDates.match(/([a-z][a-z\s]*?)(?:rupees?|rs\.?|₹)/i);
  if (phrase) {
    const amount = wordsToNumber(phrase[1]);
    if (amount) return amount;
  }

  const anyWords = withoutDates.match(/\b[a-z][a-z\s]*(?:hundred|thousand|lakh|crore)[a-z\s]*\b/i);
  if (anyWords) {
    const amount = wordsToNumber(anyWords[0]);
    if (amount) return amount;
  }

  return null;
}

function matchVoiceCategory(text) {
  const lower = String(text || '').toLowerCase();
  let best = null;

  for (const category of state.settings.categories) {
    const aliases = VOICE_CATEGORY_ALIASES[category.id] || [category.name];
    for (const alias of aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (pattern.test(lower) && (!best || alias.length > best.alias.length)) {
        best = { category, alias };
      }
    }
  }

  return best ? best.category : null;
}

function parseVoiceTranscript(text) {
  const original = String(text || '').replace(/\s+/g, ' ').trim();
  if (!original) return null;
  const lower = original.toLowerCase();

  let type = 'expense';
  if (/\b(income|received|salary|wage|wages|deposit|refund|earned|bonus|paid\s+in)\b/.test(lower)) {
    type = 'income';
  } else if (/\b(spent|expense|expenses|paid|bought|charge|cost|added|withdrawn)\b/.test(lower)) {
    type = 'expense';
  }

  const category = matchVoiceCategory(original);
  return {
    type,
    amount: extractVoiceAmount(original),
    categoryId: category ? category.id : null,
    date: parseVoiceDate(original),
    note: original.slice(0, 120),
  };
}

if (voiceButton) {
  voiceButton.addEventListener('click', () => {
    if (voiceListening) stopVoiceInput();
    else startVoiceInput();
  });
  if (voiceStop) voiceStop.addEventListener('click', stopVoiceInput);
  if (voiceClose) voiceClose.addEventListener('click', resetVoiceInput);

  if (!voiceSupported) {
    voiceButton.disabled = true;
    const label = voiceLabel();
    if (label) label.textContent = 'Voice not supported';
    voiceButton.title = 'Voice input needs Chrome or Edge';
    if (voiceHint) voiceHint.textContent = 'Voice input needs Chrome or Edge, or type the details.';
  }
}

transactionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  finalizeVoiceInput();

  if (!transactionForm.reportValidity()) return;

  const data = new FormData(transactionForm);
  const date = String(data.get('date') || '');
  const amount = round2(Number(data.get('amount')));
  const category = String(data.get('category') || '');
  const note = String(data.get('note') || '').trim().slice(0, 120);
  const type = state.dialogType;

  if (!isValidISODate(date) || !Number.isFinite(amount) || amount <= 0) {
    showFormError('Enter a valid date and an amount greater than zero.');
    return;
  }

  if (!state.settings.categories.some((categoryItem) => categoryItem.id === category && categoryItem.type === type)) {
    showFormError('Please choose a valid category for this transaction type.');
    return;
  }

  const wasEditing = Boolean(state.editingId);
  const submitButton = document.getElementById('submit-btn');
  submitButton.disabled = true;

  try {
    let saved;

    if (wasEditing) {
      const existing = state.transactions.find((transaction) => transaction.id === state.editingId);
      if (!existing) {
        closeTransactionDialog();
        return;
      }
      saved = await updateTransactionToCloud(state.editingId, { date, amount, type, category, note });
      const index = state.transactions.findIndex((transaction) => transaction.id === state.editingId);
      if (index !== -1) state.transactions[index] = saved;
    } else {
      saved = await insertTransactionToCloud({ date, amount, type, category, note });
      state.transactions.push(saved);
    }

    closeTransactionDialog();

    if (state.view !== 'transactions') state.month = monthKeyFromISO(date);
    renderDashboard();
    renderTransactions();
    renderReports();
    renderSettings();
    updateChrome();

    toast(`${type === 'income' ? 'Income' : 'Expense'} ${wasEditing ? 'updated' : 'added'}`);
  } catch (error) {
    toast(error?.message || 'Could not save that transaction. Please try again.', 'error');
  } finally {
    submitButton.disabled = false;
  }
});

$('#close-dialog').addEventListener('click', closeTransactionDialog);
$('#cancel-dialog').addEventListener('click', closeTransactionDialog);
transactionDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeTransactionDialog();
});
transactionDialog.addEventListener('close', () => {
  state.editingId = null;
  transactionForm.reset();
  resetVoiceInput();
});
transactionDialog.addEventListener('click', (event) => {
  if (event.target === transactionDialog) closeTransactionDialog();
});

$$('#type-toggle button').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.dialogType;
    const current = $('#category-input').value;
    setDialogType(type, current);
  });
});

/* ------------------------------------------------------------------ */
/*  Confirm dialog                                                     */
/* ------------------------------------------------------------------ */

const confirmDialog = $('#confirm-dialog');
let pendingConfirm = null;

function askConfirm({ title, message, confirmLabel = 'Confirm', danger = true }) {
  if (confirmDialog.open) {
    const previous = pendingConfirm;
    pendingConfirm = null;
    if (previous) previous(false);
    confirmDialog.close();
  }

  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;

  const okButton = $('#confirm-ok');
  okButton.textContent = confirmLabel;
  okButton.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;

  confirmDialog.showModal();

  return new Promise((resolve) => {
    pendingConfirm = resolve;
  });
}

function settleConfirm(value) {
  if (!pendingConfirm) return;
  const resolve = pendingConfirm;
  pendingConfirm = null;
  if (confirmDialog.open) confirmDialog.close();
  resolve(value);
}

$('#confirm-ok').addEventListener('click', () => settleConfirm(true));
$('#confirm-cancel').addEventListener('click', () => settleConfirm(false));
confirmDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  settleConfirm(false);
});

/* ------------------------------------------------------------------ */
/*  Actions                                                            */
/* ------------------------------------------------------------------ */

async function deleteTransaction(id) {
  const transaction = state.transactions.find((item) => item.id === id);
  if (!transaction) return;

  const ok = await askConfirm({
    title: `Delete this ${transaction.type}?`,
    message: `${money(transaction.amount)} · ${categoryName(transaction.category)} on ${formatDate(transaction.date, { day: '2-digit', month: 'short', year: 'numeric' })}${transaction.note ? ` · ${transaction.note}` : ''} This cannot be undone.`,
    confirmLabel: 'Delete',
  });

  if (!ok) return;

  try {
    await deleteTransactionRow(id);
    state.transactions = state.transactions.filter((item) => item.id !== id);
    renderDashboard();
    renderTransactions();
    renderReports();
    renderSettings();
    toast('Transaction deleted');
  } catch (error) {
    toast(error?.message || 'Could not delete that transaction. Please try again.', 'error');
  }
}

function clearFilters() {
  state.query = '';
  state.categoryFilter = 'all';
  state.txType = 'all';
  state.sort = 'newest';
  $('#search-input').value = '';
  $('#filter-category').value = 'all';
  $('#sort-select').value = 'newest';
  renderTransactions();
}

function filterByCategory(categoryId) {
  if (!state.settings.categories.some((category) => category.id === categoryId)) return;
  state.txType = 'all';
  state.categoryFilter = categoryId;
  state.query = '';
  $('#search-input').value = '';
  $('#filter-category').value = categoryId;
  updateTxTabs();
  renderTransactions();
  goTo('transactions');
}

function handleListAction(event) {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;

  const action = trigger.dataset.action;
  const id = trigger.dataset.id;

  if (action === 'edit') {
    const transaction = state.transactions.find((item) => item.id === id);
    if (transaction) openTransactionDialog(transaction);
  } else if (action === 'delete') {
    deleteTransaction(id);
  } else if (action === 'add') {
    openTransactionDialog();
  } else if (action === 'clear-filters') {
    clearFilters();
  } else if (action === 'clear-dash-filters') {
    state.dashType = 'all';
    renderDashboard();
  } else if (action === 'edit-goal') {
    goToSettingsAndFocus('goal-name');
  } else if (action === 'set-budget') {
    goToSettingsAndFocus('set-budget');
  }
}

/* ------------------------------------------------------------------ */
/*  CSV / JSON export and import                                       */
/* ------------------------------------------------------------------ */

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(transactions) {
  const rows = [['date', 'type', 'amount', 'category', 'note', 'created_at']];
  const sorted = transactions.slice().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  for (const transaction of sorted) {
    rows.push([
      transaction.date,
      transaction.type,
      transaction.amount.toFixed(2),
      categoryName(transaction.category),
      transaction.note,
      new Date(transaction.createdAt).toISOString(),
    ]);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCsv(transactions, filename) {
  if (!transactions.length) {
    toast('There are no transactions to export', 'error');
    return;
  }
  downloadFile(filename, buildCsv(transactions), 'text/csv;charset=utf-8');
  toast(`Exported ${transactions.length} ${transactions.length === 1 ? 'transaction' : 'transactions'}`);
}

function exportBackup() {
  const payload = {
    app: 'ledger',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    transactions: state.transactions,
  };
  downloadFile(`ledger-backup-${todayISO()}.json`, JSON.stringify(payload, null, 2), 'application/json');
  toast('Backup exported');
}

function parseBackup(data) {
  const rawTransactions = Array.isArray(data)
    ? data
    : data && (Array.isArray(data.transactions) ? data.transactions : Array.isArray(data.expenses) ? data.expenses : null);

  if (!rawTransactions) return null;

  const parsed = rawTransactions.map(parseTransaction);
  if (parsed.some((transaction) => !transaction)) return null;

  const rawSettings = !Array.isArray(data) && data && data.settings ? data.settings : null;

  return {
    transactions: dedupeIds(parsed),
    settings: rawSettings ? normalizeSettings(rawSettings) : null,
  };
}

/* ------------------------------------------------------------------ */
/*  Event wiring                                                       */
/* ------------------------------------------------------------------ */

function bindEvents() {
  $('#add-btn').addEventListener('click', () => openTransactionDialog());
  $('#quick-transfer-btn').addEventListener('click', () => openTransactionDialog(null, {
    type: 'expense',
    note: 'Quick transfer',
    title: 'Quick transfer',
  }));
  $('#sidebar-settings').addEventListener('click', () => goTo('settings'));

  $('#prev-month').addEventListener('click', () => {
    state.month = shiftMonth(state.month, -1);
    updateChrome();
    renderDashboard();
    renderReports();
  });

  $('#next-month').addEventListener('click', () => {
    state.month = shiftMonth(state.month, 1);
    updateChrome();
    renderDashboard();
    renderReports();
  });

  $('#this-month-btn').addEventListener('click', () => {
    state.month = currentMonthKey();
    updateChrome();
    renderDashboard();
    renderReports();
  });

  $('#export-csv-btn').addEventListener('click', () => {
    if (state.view !== 'dashboard' && state.view !== 'reports') return;
    exportCsv(transactionsInMonth(state.month), `ledger-${state.month}.csv`);
  });

  $$('#dash-type-tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      state.dashType = button.dataset.dashType;
      renderDashboard();
    });
  });

  $$('#tx-type-tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      state.txType = button.dataset.txType;
      renderTransactions();
    });
  });

  $('#search-input').addEventListener('input', (event) => {
    state.query = event.target.value;
    renderTransactions();
  });

  $('#filter-category').addEventListener('change', (event) => {
    state.categoryFilter = event.target.value;
    renderTransactions();
  });

  $('#sort-select').addEventListener('change', (event) => {
    state.sort = event.target.value;
    renderTransactions();
  });

  $('#clear-filters').addEventListener('click', clearFilters);

  $('#dashboard-transactions').addEventListener('click', handleListAction);
  $('#transactions-list').addEventListener('click', handleListAction);
  $('#transactions-empty').addEventListener('click', handleListAction);
  $('#cashflow-chart').addEventListener('click', handleListAction);
  $('#goal-content').addEventListener('click', handleListAction);
  $('#budget-content').addEventListener('click', handleListAction);

  $('#category-gauge').addEventListener('click', (event) => {
    const row = event.target.closest('[data-category]');
    if (row) filterByCategory(row.dataset.category);
  });

  $('#report-expense-categories').addEventListener('click', (event) => {
    const row = event.target.closest('[data-category]');
    if (row) filterByCategory(row.dataset.category);
  });

  $('#report-income-categories').addEventListener('click', (event) => {
    const row = event.target.closest('[data-category]');
    if (row) filterByCategory(row.dataset.category);
  });

  $('#set-currency').addEventListener('change', async (event) => {
    state.settings.currency = event.target.value;
    try {
      await saveSettingsToCloud(state.settings);
      $('#budget-prefix').textContent = CURRENCY_SYMBOL[state.settings.currency] || '₹';
      renderDashboard();
      renderTransactions();
      renderReports();
      renderSettings();
      toast('Currency updated');
    } catch (error) {
      toast(error?.message || 'Could not save currency. Please try again.', 'error');
    }
  });

  $('#save-details').addEventListener('click', async () => {
      const budgetValue = Number($('#set-budget').value);
      state.settings.budget = Number.isFinite(budgetValue) && budgetValue > 0 ? round2(budgetValue) : 0;

      const goalTarget = Number($('#goal-target').value);
      const goalSaved = Number($('#goal-saved').value);
      state.settings.goal = Number.isFinite(goalTarget) && goalTarget > 0
        ? {
            name: $('#goal-name').value.trim().slice(0, 40) || 'Savings goal',
            target: round2(goalTarget),
            saved: Number.isFinite(goalSaved) && goalSaved >= 0 ? round2(goalSaved) : 0,
          }
        : null;

      try {
        await saveSettingsToCloud(state.settings);
        renderDashboard();
        renderTransactions();
        renderReports();
        renderSettings();
        toast(state.settings.goal ? 'Details saved' : 'Settings saved');
      } catch (error) {
        toast(error?.message || 'Could not save details. Please try again.', 'error');
      }
    });

  $('#add-category-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const input = $('#new-category-name');
    const name = input.value.trim().slice(0, 40);
    if (!name) return;

    if (state.settings.categories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
      toast('That category already exists', 'error');
      return;
    }

    const type = $('#new-category-type').value === 'income' ? 'income' : 'expense';
    const color = CATEGORY_PALETTE[state.settings.categories.length % CATEGORY_PALETTE.length];
    const newCategory = {
      id: `cat-${uid().slice(0, 8)}`,
      name,
      color,
      type,
    };
    state.settings.categories.push(newCategory);

    try {
      await saveSettingsToCloud(state.settings);
      input.value = '';

      renderDashboard();
      renderTransactions();
      renderReports();
      renderSettings();
      toast('Category added');
    } catch (error) {
      state.settings.categories = state.settings.categories.filter((category) => category.id !== newCategory.id);
      toast(error?.message || 'Could not save the category. Please try again.', 'error');
    }
  });

  $('#category-manager').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-delete-category]');
    if (!button || button.disabled) return;

    const id = button.dataset.deleteCategory;
    const category = state.settings.categories.find((item) => item.id === id);
    if (!category) return;

    const used = state.transactions.some((transaction) => transaction.category === id);
    if (used) {
      toast('Move or delete those transactions first', 'error');
      return;
    }

    const sameTypeCount = state.settings.categories.filter((item) => item.type === category.type).length;
    if (sameTypeCount <= 1) {
      toast('Keep at least one category of each type', 'error');
      return;
    }

    const ok = await askConfirm({
      title: `Remove ${category.name}?`,
      message: 'This category will no longer be available. No transactions use it, so nothing else changes.',
      confirmLabel: 'Remove category',
    });

    if (!ok) return;

    const previousCategories = state.settings.categories;
    state.settings.categories = state.settings.categories.filter((item) => item.id !== id);

    try {
      await saveSettingsToCloud(state.settings);
      renderDashboard();
      renderTransactions();
      renderReports();
      renderSettings();
      toast('Category removed');
    } catch (error) {
      state.settings.categories = previousCategories;
      toast(error?.message || 'Could not remove the category. Please try again.', 'error');
    }
  });

  $('#export-json-btn').addEventListener('click', exportBackup);
  $('#export-csv-all-btn').addEventListener('click', () => exportCsv(state.transactions, 'ledger-all.csv'));

  $('#clear-expenses-btn').addEventListener('click', async () => {
    if (!state.transactions.length) {
      toast('There are no transactions to clear', 'error');
      return;
    }

    const ok = await askConfirm({
      title: 'Clear all transactions?',
      message: `This permanently deletes all ${state.transactions.length} transactions. Your settings, categories and goal stay. Export a backup first if you want to keep them.`,
      confirmLabel: 'Delete all transactions',
    });

    if (!ok) return;

    try {
      await clearTransactionsCloud();
      state.transactions = [];
      renderDashboard();
      renderTransactions();
      renderReports();
      renderSettings();
      toast('All transactions cleared');
    } catch (error) {
      toast(error?.message || 'Could not clear transactions. Please try again.', 'error');
    }
  });

  $('#import-file').addEventListener('change', (event) => {
  event.target.value = '';
  toast('Cloud import is not enabled yet. Export a JSON backup instead.', 'error');
});

  window.addEventListener('hashchange', route);
}

const authView = document.getElementById('auth-view');
const signinForm = document.getElementById('signin-form');
const signinEmail = document.getElementById('signin-email');
const signinPassword = document.getElementById('signin-password');
const signinError = document.getElementById('signin-error');
const signinSubmit = document.getElementById('signin-submit');
const authStatus = document.getElementById('auth-status');

function showAuthView(message = '') {
  document.body.classList.add('auth-required');
  if (authView) authView.hidden = false;
  if (authStatus) authStatus.textContent = message;
  clearSigninError();
  if (signinEmail && document.activeElement !== signinEmail) signinEmail.focus();
}

function showAppView() {
  document.body.classList.remove('auth-required');
  if (authView) authView.hidden = true;
}

function showSigninError(message) {
  if (!signinError) return;
  signinError.textContent = message;
  signinError.hidden = false;
}

function clearSigninError() {
  if (!signinError) return;
  signinError.textContent = '';
  signinError.hidden = true;
}

function updateUserMeta() {
  const avatar = document.getElementById('sidebar-avatar');
  const name = document.getElementById('sidebar-user-name');
  const email = document.getElementById('sidebar-user-email');
  const label = state.userEmail || 'Personal account';
  if (email) email.textContent = label;
  if (name) name.textContent = state.userEmail ? state.userEmail.split('@')[0] : 'Fazalulla';
  if (avatar) avatar.textContent = state.userEmail ? state.userEmail.charAt(0).toUpperCase() : 'F';
}

function resetSessionState() {
  state.transactions = [];
  state.settings = defaultSettings();
  state.userId = null;
  state.userEmail = '';
  state.ready = false;
  state.loading = false;
  state.editingId = null;
  updateUserMeta();
}

async function enterApp(session) {
  if (!session || !session.user) {
    showAuthView('Please sign in to continue.');
    return;
  }

  state.userId = session.user.id;
  state.userEmail = session.user.email || '';
  updateUserMeta();
  showAuthView('Loading your data…');
  state.loading = true;

  try {
    const [transactions, settings] = await Promise.all([
      loadTransactionsFromCloud(),
      loadSettingsFromCloud(),
    ]);

    state.transactions = transactions;
    state.settings = settings;
    state.ready = true;
    state.loading = false;
    showAppView();
    route();
    toast(state.userEmail ? `Signed in as ${state.userEmail}` : 'Signed in');
  } catch (error) {
    state.loading = false;
    try {
      if (supabaseClient) await supabaseClient.auth.signOut();
    } catch (signOutError) {
      // Ignore sign-out failures; the local reset below still returns to sign-in.
    }
    resetSessionState();
    showAuthView(`Could not load your data: ${error?.message || error}`);
  }
}

async function handleSignIn(event) {
  event.preventDefault();

  if (!supabaseClient) {
    showSigninError('Supabase could not load. Check the network/CDN and try again.');
    return;
  }

  clearSigninError();
  const email = signinEmail.value.trim();
  const password = signinPassword.value;

  if (!email || !password) {
    showSigninError('Enter your email and password.');
    return;
  }

  signinSubmit.disabled = true;
  signinSubmit.textContent = 'Signing in…';
  if (authStatus) authStatus.textContent = '';

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await enterApp(data.session);
  } catch (error) {
    const message = error?.message || 'Could not sign in.';
    showSigninError(message === 'Invalid login credentials' ? 'Incorrect email or password.' : message);
    if (authStatus) authStatus.textContent = '';
  } finally {
    signinSubmit.disabled = false;
    signinSubmit.textContent = 'Sign in';
  }
}

async function handleSignOut() {
  try {
    if (supabaseClient) await supabaseClient.auth.signOut();
  } catch (error) {
    // The local reset below still returns the app to the sign-in screen.
  }

  resetSessionState();
  if (signinEmail) signinEmail.value = '';
  if (signinPassword) signinPassword.value = '';
  showAuthView('Signed out. Sign in to continue.');
}

function bindAuthEvents() {
  if (signinForm) signinForm.addEventListener('submit', handleSignIn);
  const signOutButton = document.getElementById('sign-out-btn');
  if (signOutButton) signOutButton.addEventListener('click', handleSignOut);
}

/* ------------------------------------------------------------------ */
/*  Init                                                               */
/* ------------------------------------------------------------------ */

async function init() {
  try {
    bindEvents();
    bindAuthEvents();
    updateChrome();
    renderSettings();
    renderDashboard();
    renderTransactions();
    renderReports();
  } catch (error) {
    console.error(error);
    showAuthView(`App initialization error: ${error?.message || error}`);
    return;
  }

  if (!supabaseClient) {
    showAuthView('Supabase could not load. Check the CDN/network and refresh.');
    return;
  }

  try {
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (session) await enterApp(session);
    else showAuthView('');
  } catch (error) {
    showAuthView(`Could not restore your session: ${error?.message || error}`);
  }
}

init();