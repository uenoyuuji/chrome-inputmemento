const storage = {
  getRules() {
    return new Promise((resolve) => {
      chrome.storage.sync.get({ rules: [] }, (data) => resolve(data.rules));
    });
  },
  setRules(rules) {
    return new Promise((resolve) => {
      chrome.storage.sync.set({ rules }, () => resolve());
    });
  },
};

const form = document.getElementById('rule-form');
const patternInput = document.getElementById('pattern');
const keywordsInput = document.getElementById('keywords');
const rulesList = document.getElementById('rules');
const emptyState = document.getElementById('rules-empty');
const statusEl = document.getElementById('status');
const submitButton = form.querySelector('button[type="submit"]');

let rulesCache = [];
let editingRuleId = null;

function showStatus(message) {
  statusEl.textContent = message;
  if (!message) {
    return;
  }
  setTimeout(() => {
    if (statusEl.textContent === message) {
      statusEl.textContent = '';
    }
  }, 3000);
}

function parseKeywords(rawValue) {
  return rawValue
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function createRule(pattern, keywords) {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return { id, pattern, keywords };
}

function setFormForEditing(rule) {
  editingRuleId = rule.id;
  patternInput.value = rule.pattern;
  keywordsInput.value = rule.keywords.join('\n');
  submitButton.textContent = '更新';
  patternInput.focus();
}

function resetFormState() {
  editingRuleId = null;
  form.reset();
  submitButton.textContent = '追加';
  patternInput.focus();
}

function renderRules(rules) {
  rulesList.innerHTML = '';
  if (!rules.length) {
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';
  const fragment = document.createDocumentFragment();
  rules.forEach((rule) => {
    const li = document.createElement('li');
    li.className = 'rule-item';

    const info = document.createElement('div');
    const patternEl = document.createElement('strong');
    patternEl.textContent = rule.pattern;
    const keywordsEl = document.createElement('span');
    keywordsEl.textContent = rule.keywords.join(', ');

    info.append(patternEl, keywordsEl);

    const actions = document.createElement('div');
    actions.className = 'rule-actions';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.dataset.id = rule.id;
    editButton.dataset.action = 'edit';
    editButton.className = 'edit-button';
    editButton.textContent = '編集';

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.dataset.id = rule.id;
    removeButton.dataset.action = 'remove';
    removeButton.className = 'delete-button';
    removeButton.textContent = '削除';

    actions.append(editButton, removeButton);

    li.append(info, actions);
    fragment.append(li);
  });
  rulesList.append(fragment);
}

async function loadRules() {
  rulesCache = await storage.getRules();
  renderRules(rulesCache);
}

async function saveRules(newRules) {
  rulesCache = newRules;
  await storage.setRules(rulesCache);
  renderRules(rulesCache);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pattern = patternInput.value.trim();
  const keywords = parseKeywords(keywordsInput.value);
  if (!pattern || !keywords.length) {
    showStatus('パターンとキーワードを入力してください');
    return;
  }
  if (editingRuleId) {
    const nextRules = rulesCache.map((rule) => (
      rule.id === editingRuleId ? { ...rule, pattern, keywords } : rule
    ));
    await saveRules(nextRules);
    showStatus('ルールを更新しました');
  } else {
    const nextRules = [...rulesCache, createRule(pattern, keywords)];
    await saveRules(nextRules);
    showStatus('ルールを追加しました');
  }
  resetFormState();
});

rulesList.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button || !button.dataset.id) {
    return;
  }
  const targetId = button.dataset.id;
  const action = button.dataset.action;
  if (action === 'edit') {
    const rule = rulesCache.find((item) => item.id === targetId);
    if (rule) {
      setFormForEditing(rule);
      showStatus('編集モード: ルールを更新してください');
    }
    return;
  }
  if (action === 'remove') {
    const nextRules = rulesCache.filter((rule) => rule.id !== targetId);
    await saveRules(nextRules);
    if (editingRuleId === targetId) {
      resetFormState();
    }
    showStatus('ルールを削除しました');
  }
});

loadRules();
