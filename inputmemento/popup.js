const storage = {
  getRules() {
    return new Promise((resolve) => {
      chrome.storage.sync.get({ rules: [] }, (data) => resolve(data.rules));
    });
  },
};

const keywordsList = document.getElementById('keywords-list');
const emptyNotice = document.getElementById('keywords-empty');
const patternEl = document.getElementById('active-pattern');
const messageEl = document.getElementById('message');
const optionsButton = document.getElementById('open-options');

let currentTabId = null;
let currentRule = null;
let messageTimer = null;

optionsButton.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

function showMessage(text) {
  clearTimeout(messageTimer);
  messageEl.textContent = text || '';
  if (!text) {
    return;
  }
  messageTimer = setTimeout(() => {
    messageEl.textContent = '';
  }, 3000);
}

function globToRegex(pattern) {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const replaced = escaped.replace(/\\\*/g, '.*');
  return new RegExp(`^${replaced}$`);
}

function findRule(rules, url) {
  for (const rule of rules) {
    try {
      const regex = globToRegex(rule.pattern);
      if (regex.test(url)) {
        return rule;
      }
    } catch (error) {
      // ignore malformed patterns
    }
  }
  return null;
}

function tokenizeValue(value) {
  if (!value) {
    return [];
  }
  return value
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function buildSelectionSet(value) {
  return new Set(tokenizeValue(value));
}

function renderKeywords(keywords, preselected = new Set()) {
  keywordsList.innerHTML = '';
  if (!keywords || !keywords.length) {
    emptyNotice.style.display = 'block';
    return;
  }
  emptyNotice.style.display = 'none';
  const fragment = document.createDocumentFragment();
  keywords.forEach((keyword, index) => {
    const li = document.createElement('li');
    li.className = 'keyword-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `keyword-${index}`;
    checkbox.dataset.keyword = keyword;
    if (preselected.has(keyword)) {
      checkbox.checked = true;
    }

    const label = document.createElement('label');
    label.setAttribute('for', checkbox.id);
    label.textContent = keyword;

    checkbox.addEventListener('change', handleSelectionChange);

    li.append(checkbox, label);
    fragment.append(li);
  });
  keywordsList.append(fragment);
}

function handleSelectionChange() {
  const selected = Array.from(keywordsList.querySelectorAll('input[type="checkbox"]:checked'))
    .map((input) => input.dataset.keyword);
  const text = selected.join(' ');
  sendKeywordsToPage(text);
}

function sendKeywordsToPage(text) {
  if (currentTabId == null) {
    showMessage('タブ情報を取得できませんでした');
    return;
  }
  chrome.tabs.sendMessage(
    currentTabId,
    { type: 'inputMementoInsert', text },
    (response) => {
      if (chrome.runtime.lastError) {
        showMessage('このページには挿入できません');
        return;
      }
      if (!response || !response.success) {
        showMessage(response && response.error ? response.error : '挿入に失敗しました');
        return;
      }
      showMessage(text ? '挿入しました' : '入力をクリアしました');
    },
  );
}

function fetchCurrentValue() {
  return new Promise((resolve) => {
    if (currentTabId == null) {
      resolve('');
      return;
    }
    chrome.tabs.sendMessage(
      currentTabId,
      { type: 'inputMementoRequestValue' },
      (response) => {
        if (chrome.runtime.lastError || !response || !response.success) {
          resolve('');
          return;
        }
        resolve(response.value || '');
      },
    );
  });
}

function queryActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs[0]);
    });
  });
}

async function init() {
  const tab = await queryActiveTab();
  if (!tab || !tab.url) {
    showMessage('タブのURLを取得できません');
    return;
  }
  currentTabId = tab.id;
  const rules = await storage.getRules();
  currentRule = findRule(rules, tab.url);
  if (!currentRule) {
    patternEl.textContent = '';
    renderKeywords([]);
    return;
  }
  const currentValue = await fetchCurrentValue();
  patternEl.textContent = `パターン: ${currentRule.pattern}`;
  renderKeywords(currentRule.keywords, buildSelectionSet(currentValue));
}

init();
