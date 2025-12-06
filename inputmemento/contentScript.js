const DISALLOWED_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'color',
  'file',
  'image',
  'range',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
  'hidden',
]);

const insertionState = new WeakMap();
let lastEditableElement = null;

function isEligibleInput(element) {
  if (!element) {
    return false;
  }
  if (element.isContentEditable) {
    return true;
  }
  if (element.tagName === 'TEXTAREA') {
    return true;
  }
  if (element.tagName === 'INPUT') {
    const type = (element.type || 'text').toLowerCase();
    return !DISALLOWED_INPUT_TYPES.has(type);
  }
  return false;
}

function rememberEditable(event) {
  if (isEligibleInput(event.target)) {
    lastEditableElement = event.target;
  }
}

// Remember the last focused editable field so popup commands know where to insert text.
document.addEventListener('focusin', rememberEditable, true);

function findEditableElement() {
  if (isEligibleInput(document.activeElement)) {
    return document.activeElement;
  }
  if (isEligibleInput(lastEditableElement)) {
    return lastEditableElement;
  }
  const candidate = document.querySelector('input[type="text"], input:not([type]), textarea, [contenteditable="true"]');
  if (isEligibleInput(candidate)) {
    return candidate;
  }
  return null;
}

function getElementValue(element) {
  if (element.isContentEditable) {
    return element.textContent || '';
  }
  return element.value || '';
}

function setElementValue(element, value) {
  const nextValue = value || '';
  element.focus();
  if (element.isContentEditable) {
    element.textContent = nextValue;
  } else {
    element.value = nextValue;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

function mergeWithBase(baseValue, insertValue) {
  if (!baseValue) {
    return insertValue;
  }
  if (!insertValue) {
    return baseValue;
  }
  const needsSpace = !/\s$/.test(baseValue);
  const separator = needsSpace ? ' ' : '';
  return `${baseValue}${separator}${insertValue}`;
}

function applyKeywords(element, keywordsText) {
  const text = keywordsText || '';
  const existingState = insertionState.get(element);
  if (!text) {
    if (existingState) {
      setElementValue(element, existingState.baseValue);
      insertionState.delete(element);
    }
    return;
  }
  const baseValue = existingState ? existingState.baseValue : getElementValue(element);
  const nextValue = mergeWithBase(baseValue, text);
  setElementValue(element, nextValue);
  if (!existingState) {
    insertionState.set(element, { baseValue });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message) {
    return;
  }
  if (message.type === 'inputMementoInsert') {
    const target = findEditableElement();
    if (!target) {
      sendResponse({ success: false, error: '入力フィールドが見つかりません' });
      return;
    }
    applyKeywords(target, message.text);
    sendResponse({ success: true });
    return;
  }
  if (message.type === 'inputMementoRequestValue') {
    const target = findEditableElement();
    if (!target) {
      sendResponse({ success: false, error: '入力フィールドが見つかりません' });
      return;
    }
    sendResponse({ success: true, value: getElementValue(target) });
  }
});
