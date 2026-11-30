(function () {
  const STORAGE_KEY = 'wosov_state_v1';
  const UNDO_WINDOW_MS = 10000;
  const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
  const COMMAND_DB_KEY = 'wosov_command_db_v1';
  const HANDSFREE_KEY = 'wosov_handsfree_v1';
  const ON_DEVICE_TIMEOUT_MS = 9000;
  const KEYBOARD_LANGS = ['en-IN', 'hi-IN', 'ta-IN'];
  const DEFAULT_COMMANDS = [
    { id: 'bill', intent: 'bill', label: 'Billing', examples: ['Bill two Tata Salt and half kilo Toor Dal, UPI', 'दो पैकेट परले-जी बिल करो, नकद', 'இரண்டு பார்லே-ஜி பில் பண்ணு, பணம்'], keywords: ['bill', 'billing', 'invoice', 'invoices', 'receipt', 'checkout', 'check out', 'charge', 'payment', 'pay', 'pay now', 'total', 'amount due', 'balance due', 'customer purchase', 'register sale', 'make bill', 'create bill', 'generate invoice', 'tally', 'ledger', 'cost', 'price', 'rate', 'bill pannu', 'bech', 'bikri', 'vendu'] },
    { id: 'damage', intent: 'damage', label: 'Damage / expiry', examples: ['Mark three Amul Milk packets damaged today', 'तीन अमूल मिल्क खराब मार्क करो', 'மூன்று அமுல் பால் சேதம் என்று குறிக்க'], keywords: ['damage', 'damaged', 'mark damage', 'mark damaged', 'broken', 'break', 'defective', 'defect', 'spoiled', 'spoil', 'rotten', 'wastage', 'waste', 'loss', 'write off', 'writeoff', 'shrink', 'shrinkage', 'bad item', 'bad stock', 'quality issue', 'kharaab', 'kharab', 'tuta', 'toota', 'sad'] },
    { id: 'stock', intent: 'stock', label: 'Stock check', examples: ['Show stock', 'स्टॉक दिखाओ', 'ஸ்டாக் காட்டு'], keywords: ['stock', 'inventory', 'check stock', 'show stock', 'stock balance', 'available stock', 'remaining stock', 'quantity left', 'how many left', 'on hand', 'in hand', 'catalogue', 'catalog', 'product list', 'item list', 'list products', 'list items', 'maal', 'bhandar'] },
    { id: 'alerts', intent: 'alerts', label: 'Warnings', examples: ['Read alerts', 'अलर्ट पढ़ो', 'எச்சரிக்கைகளைப் படி'], keywords: ['alert', 'alerts', 'warning', 'warnings', 'read alerts', 'read warnings', 'low stock', 'stock low', 'reorder', 'reorder level', 'expire', 'expiry', 'expiring', 'near expiry', 'out of stock', 'shortage', 'reminder', 'notify', 'check warnings', 'what needs ordering'] },
    { id: 'sales', intent: 'sales', label: 'Sales log', examples: ['Show sales', 'बिक्री दिखाओ', 'விற்பனையைக் காட்டு'], keywords: ['sales', 'show sales', 'sales log', 'sales report', 'today sales', 'revenue', 'turnover', 'transactions', 'sales history', 'sold items', 'daily sales', 'collection', 'cash collection'] },
    { id: 'orders', intent: 'orders', label: 'Orders & suppliers', examples: ['Show orders', 'ऑर्डर दिखाओ', 'ஆர்டர்களைக் காட்டு'], keywords: ['order', 'orders', 'show orders', 'supplier', 'suppliers', 'vendor', 'vendors', 'purchase order', 'po', 'procurement', 'delivery', 'supply', 'order list', 'supplier list'] },
    { id: 'commands', intent: 'commands', label: 'List commands', examples: ['What commands do you have?', 'कमांड बताओ', 'கட்டளைகள் சொல்'], keywords: ['command', 'commands', 'list commands', 'saved commands', 'command db', 'database', 'available commands', 'what commands', 'tell commands', 'command list', 'stored commands'] },
    { id: 'help', intent: 'help', label: 'Help', examples: ['Help', 'मदद', 'உதவி'], keywords: ['help', 'help me', 'what can you do', 'features', 'capabilities', 'usage', 'guide', 'options', 'what all', 'how it works', 'madad', 'sahay', 'udavi'] }
  ];
  const LOCAL_INTENT_ORDER = ['damage', 'bill', 'sales', 'orders', 'alerts', 'stock', 'commands', 'help'];
  const LOCAL_INTENT_WORDS = DEFAULT_COMMANDS.reduce((acc, cmd) => {
    acc[cmd.intent] = (acc[cmd.intent] || []).concat(cmd.keywords || []);
    return acc;
  }, {});
  const translationCache = new Map();
  let translatorOnline = null;
  let customerVoiceLang = 'en-IN';
  let pendingCustomerReply = '';
  let pendingConfirm = null;
  let pendingPayment = null;
  let lastBillDraftText = '';
  let wisprListening = false;
  let wisprTimer = null;
  let speaking = false;
  let speechFinishTimer = null;
  let speechToken = 0;
  let lastSpokenText = '';
  const POST_SPEECH_DELAY_MS = 350;
  const REPLY_WATCH_MS = 3000;
  const WEBMIC_START_TIMEOUT_MS = 8000;
  let webMicEnabledByUser = false;
  let webMicPermissionGranted = false;
  let webMicPermissionRequest = false;
  let webMicActive = false;
  let webMicStarting = false;
  let webMicStartTimer = null;
  let webMicFailureReported = false;
  let onDeviceReady = false;
  let onDeviceSeq = 0;
  const onDeviceCallbacks = new Map();
  let commandDb = loadCommandDb();

  const defaultState = {
    stock: [
      { id: 's1', name: 'Aashirvaad Atta', synonyms: ['atta', 'aashirvaad atta', 'aata'], unitType: 'kg', qty: 18, price: 260, reorderLevel: 10, expiry: addDays(10) },
      { id: 's2', name: 'Tata Salt', synonyms: ['tata salt', 'salt', 'uppu'], unitType: 'packet', qty: 24, price: 28, reorderLevel: 12, expiry: addDays(120) },
      { id: 's3', name: 'Amul Milk', synonyms: ['amul milk', 'amul'], unitType: 'packet', qty: 8, price: 30, reorderLevel: 10, expiry: addDays(2) },
      { id: 's4', name: 'Aavin Milk', synonyms: ['aavin milk', 'aavin'], unitType: 'packet', qty: 11, price: 29, reorderLevel: 10, expiry: addDays(4) },
      { id: 's5', name: 'Parle-G', synonyms: ['parle g', 'parleg', 'parle-g', 'biscuit'], unitType: 'packet', qty: 40, price: 10, reorderLevel: 15, expiry: addDays(45) },
      { id: 's6', name: 'Sunflower Oil', synonyms: ['sunflower oil', 'oil', 'cooking oil'], unitType: 'l', qty: 6, price: 165, reorderLevel: 6, expiry: addDays(90) },
      { id: 's7', name: 'Ponni Rice', synonyms: ['ponni rice', 'rice', 'chawal', 'arisi', 'ponni'], unitType: 'kg', qty: 35, price: 72, reorderLevel: 20, expiry: addDays(180) },
      { id: 's8', name: 'Toor Dal', synonyms: ['toor dal', 'dal', 'tuvar dal', 'thuvaram paruppu', 'paruppu'], unitType: 'kg', qty: 12, price: 170, reorderLevel: 8, expiry: addDays(150) },
      { id: 's9', name: 'Sugar', synonyms: ['sugar', 'cheeni', 'sakkarai'], unitType: 'kg', qty: 14, price: 46, reorderLevel: 10, expiry: addDays(200) },
      { id: 's10', name: 'Onions', synonyms: ['onion', 'onions', 'pyaaz', 'vengayam'], unitType: 'kg', qty: 9, price: 38, reorderLevel: 12, expiry: addDays(5) }
    ],
    suppliers: [
      { name: 'Sri Lakshmi Traders', phone: '+91 98765 11001', items: ['Ponni Rice', 'Sugar', 'Toor Dal'] },
      { name: 'Kaveri Distributors', phone: '+91 98765 11002', items: ['Aashirvaad Atta', 'Sunflower Oil', 'Tata Salt'] },
      { name: 'Fresh Dairy Link', phone: '+91 98765 11003', items: ['Amul Milk', 'Aavin Milk'] }
    ],
    salesToday: [],
    shrinkage: [],
    customerOrders: [],
    supplierOrders: [],
    actions: [],
    cashToday: 0,
    upiToday: 0,
    creditToday: 0,
    pendingSync: false
  };

  let state = loadState();
  if (!state || !state.stock || state.stock.length === 0) {
    state = cloneDefault();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e){}
  }
  let undoStack = null;
  let undoTimer = null;

  const els = {
    tabs: document.querySelectorAll('.tab-btn'),
    panels: document.querySelectorAll('.tab-panel'),
    ownerLang: document.getElementById('ownerLang'),
    customerLang: document.getElementById('customerLang'),
    offlinePill: document.getElementById('offlinePill'),
    metricSales: document.getElementById('metricSales'),
    metricTxn: document.getElementById('metricTxn'),
    metricCash: document.getElementById('metricCash'),
    metricUpi: document.getElementById('metricUpi'),
    metricCredit: document.getElementById('metricCredit'),
    metricStockValue: document.getElementById('metricStockValue'),
    metricLowStock: document.getElementById('metricLowStock'),
    metricShrinkage: document.getElementById('metricShrinkage'),
    metricOrders: document.getElementById('metricOrders'),
    alertsRow: document.getElementById('alertsRow'),
    recentActions: document.getElementById('recentActions'),
    voiceStateText: document.getElementById('voiceStateText'),
    voiceCardTitle: document.getElementById('voiceCardTitle'),
    voiceCardBody: document.getElementById('voiceCardBody'),
    voiceCardActions: document.getElementById('voiceCardActions'),
    heardText: document.getElementById('heardText'),
    stockGrid: document.getElementById('stockGrid'),
    supplierList: document.getElementById('supplierList'),
    poList: document.getElementById('poList'),
    salesList: document.getElementById('salesList'),
    shrinkList: document.getElementById('shrinkList'),
    micBtn: document.getElementById('micBtn'),
    micLabel: document.getElementById('micLabel'),
    micHint: document.getElementById('micHint'),
    undoToast: document.getElementById('undoToast'),
    undoBtn: document.getElementById('undoBtn'),
    custHindi: document.getElementById('custHindi'),
    custToTamil: document.getElementById('custToTamil'),
    ownerTamilReply: document.getElementById('ownerTamilReply'),
    ownerToHindi: document.getElementById('ownerToHindi'),
    btnTranslateDemo: document.getElementById('btnTranslateDemo'),
    btnSaveCustOrder: document.getElementById('btnSaveCustOrder'),
    connectivityHint: document.getElementById('connectivityHint'),
    lastSync: document.getElementById('lastSync'),
    translatorStatus: document.getElementById('translatorStatus'),
    wisprBox: document.getElementById('wisprBox'),
    footerWisprBox: document.getElementById('footerWisprBox'),
    keyboardBox: document.getElementById('keyboardBox'),
    btnUseKeyboard: document.getElementById('btnUseKeyboard'),
    kbChips: document.querySelectorAll('.kb-chip'),
    lblCustomerSays: document.getElementById('lblCustomerSays'),
    lblOwnerView: document.getElementById('lblOwnerView'),
    lblOwnerReply: document.getElementById('lblOwnerReply'),
    lblCustomerReceives: document.getElementById('lblCustomerReceives'),
    speakCustomerBtn: document.getElementById('btnSpeakCustomer'),
    translationStatus: document.getElementById('translationStatus'),
    onDeviceStatus: document.getElementById('onDeviceStatus')
  };

  customerVoiceLang = (els.customerLang && els.customerLang.value) || 'en-IN';

  function addDays(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function cloneDefault() {
    try { return JSON.parse(JSON.stringify(defaultState)); } catch(e) { return defaultState; }
  }
  function loadState() {
    try {
      if (!localStorage.getItem('wosov_reset_v2')) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.setItem('wosov_reset_v2', '1');
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefault();
      const parsed = JSON.parse(raw);
      const base = cloneDefault();
      if (parsed && Array.isArray(parsed.stock) && parsed.stock.length >= 5) base.stock = parsed.stock;
      if (!base.stock || base.stock.length === 0) base.stock = cloneDefault().stock;
      if (parsed && Array.isArray(parsed.suppliers) && parsed.suppliers.length > 0) base.suppliers = parsed.suppliers;
      if (!base.suppliers || base.suppliers.length === 0) base.suppliers = cloneDefault().suppliers;
      base.salesToday = Array.isArray(parsed && parsed.salesToday) ? parsed.salesToday : base.salesToday;
      base.shrinkage = Array.isArray(parsed && parsed.shrinkage) ? parsed.shrinkage : base.shrinkage;
      base.customerOrders = Array.isArray(parsed && parsed.customerOrders) ? parsed.customerOrders : base.customerOrders;
      base.supplierOrders = Array.isArray(parsed && parsed.supplierOrders) ? parsed.supplierOrders : base.supplierOrders;
      base.actions = Array.isArray(parsed && parsed.actions) ? parsed.actions : base.actions;
      if (parsed && typeof parsed.cashToday === 'number') base.cashToday = parsed.cashToday;
      if (parsed && typeof parsed.upiToday === 'number') base.upiToday = parsed.upiToday;
      if (parsed && typeof parsed.creditToday === 'number') base.creditToday = parsed.creditToday;
      return base;
    } catch (e) {
      try { localStorage.removeItem(STORAGE_KEY); } catch(e2){}
      return cloneDefault();
    }
  }

  function saveState(pushUndoLabel) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (pushUndoLabel) showUndo(pushUndoLabel);
    renderAll();
  }

  function showUndo(label) {
    undoStack = JSON.stringify(state);
    els.undoToast.classList.add('show');
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => {
      els.undoToast.classList.remove('show');
      undoStack = null;
    }, UNDO_WINDOW_MS);
  }

  function doUndo() {
    if (!undoStack) return;
    try {
      state = JSON.parse(undoStack);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      undoStack = null;
      els.undoToast.classList.remove('show');
      renderAll();
      assistantSay('undo_done');
      addAction('Undo applied');
    } catch (e) {}
  }
  els.undoBtn.addEventListener('click', doUndo);
  els.undoBtn.addEventListener('touchend', (e) => { e.preventDefault(); doUndo(); }, { passive: false });

  function addAction(text) {
    state.actions.unshift({ text, at: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) });
    state.actions = state.actions.slice(0, 8);
  }

  // Tabs
  function activateTab(btn) {
    els.tabs.forEach(b => b.classList.remove('active'));
    els.panels.forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    const panel = document.getElementById('tab-' + btn.dataset.tab);
    if (panel) panel.classList.add('active');
  }
  els.tabs.forEach(btn => {
    btn.addEventListener('click', () => activateTab(btn));
    btn.addEventListener('touchend', (e) => { e.preventDefault(); activateTab(btn); }, { passive: false });
  });

  // Network simulation
  function updateNetwork() {
    const online = navigator.onLine;
    els.offlinePill.textContent = online ? 'Online' : 'Offline';
    els.offlinePill.classList.toggle('off', !online);
    els.connectivityHint.textContent = online ? 'All changes saved locally' : 'Offline, awaiting synchronisation';
    if (!online) {
      state.pendingSync = true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  }
  window.addEventListener('online', updateNetwork);
  window.addEventListener('offline', updateNetwork);

  function formatINR(n) {
    return '₹' + Number(n).toLocaleString('en-IN');
  }

  function normalizeSpeech(s) {
    return (s || '').toLowerCase().replace(/[^\w\s\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function paymentModeFromText(raw) {
    const t = normalizeSpeech(raw);
    const compact = t.replace(/[^a-z0-9]/g, '');
    if (/\b(upi|gpay|phonepe|paytm|google pay)\b/.test(t) || /\bu\s*p\s*i\b/.test(t) || /you\s*p(ee|ay)/.test(t) || /यूपीआई|युपीआई|யூபிஐ/.test(raw) || compact === 'upi' || /upi/.test(compact)) return 'UPI';
    if (/\b(cash|kash|nagad|rokda|paisa)\b/.test(t) || /नकद|कैश|கேஷ்|ரொக்கம்|பணம்/.test(raw)) return 'Cash';
    return null;
  }

  function localIntentFromText(raw) {
    const t = normalizeSpeech(raw);
    const padded = ' ' + t + ' ';
    for (const intent of LOCAL_INTENT_ORDER) {
      const words = LOCAL_INTENT_WORDS[intent] || [];
      for (const word of words) {
        const key = normalizeSpeech(word);
        if (key && padded.includes(' ' + key + ' ')) return intent;
      }
    }
    return null;
  }

  function myMemoryCode(tag) {
    const code = String(tag || 'en-IN').split('-')[0].toLowerCase();
    return code === 'in' ? 'en' : code;
  }

  function langName(tag) {
    const selects = [els.ownerLang, els.customerLang];
    for (const sel of selects) {
      if (!sel) continue;
      const opt = Array.from(sel.options || []).find(o => o.value === tag);
      if (opt) return opt.textContent;
    }
    return tag || 'English';
  }

  function loadCommandDb() {
    try {
      const saved = JSON.parse(localStorage.getItem(COMMAND_DB_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) {
        return saved.map(c => {
          const defaults = DEFAULT_COMMANDS.find(d => d.id === c.id);
          return defaults && !c.keywords ? Object.assign({}, c, { keywords: defaults.keywords }) : c;
        });
      }
      localStorage.setItem(COMMAND_DB_KEY, JSON.stringify(DEFAULT_COMMANDS));
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_COMMANDS));
  }

  function saveCommandDb(commands) {
    if (!Array.isArray(commands) || !commands.length) return;
    commandDb = commands;
    try { localStorage.setItem(COMMAND_DB_KEY, JSON.stringify(commandDb)); } catch (e) {}
  }

  function commandListText() {
    return commandDb.map(c => c.label + ': ' + (c.examples || []).join(' / ')).join('. ');
  }

  function setOnDeviceStatus(detail, ready) {
    if (typeof ready === 'boolean') onDeviceReady = ready;
    if (!els.onDeviceStatus) return;
    els.onDeviceStatus.textContent = onDeviceReady
      ? (detail || 'On-device AI: Gemini Nano ready')
      : (detail || 'On-device AI: unavailable — local answers');
    els.onDeviceStatus.classList.toggle('off', !onDeviceReady);
  }

  window.onOnDeviceStatus = function (ready) {
    setOnDeviceStatus(ready ? 'On-device AI: Gemini Nano ready' : 'On-device AI: unavailable — local answers', !!ready);
  };

  window.onOnDeviceLlmResult = function (callbackId, json) {
    const id = String(callbackId || '');
    const entry = onDeviceCallbacks.get(id);
    if (!entry) return;
    onDeviceCallbacks.delete(id);
    clearTimeout(entry.timer);
    let parsed = null;
    try { parsed = JSON.parse(json); } catch (e) {}
    if (!parsed || !parsed.available) {
      entry.resolve(null);
      return;
    }
    let result = parsed;
    if (typeof parsed.text === 'string') {
      try { result = JSON.parse(stripJson(parsed.text)); } catch (e) { result = null; }
    }
    entry.resolve(result && typeof result === 'object' ? result : null);
  };

  function rememberVoiceLanguage(tag) {
    if (tag) customerVoiceLang = tag;
  }

  function voiceReplyLang() {
    return customerVoiceLang || (els.customerLang && els.customerLang.value) || 'en-IN';
  }

  async function localizedText(text, fromTag, toTag) {
    const raw = String(text || '').trim();
    const target = toTag || voiceReplyLang();
    if (!raw) return raw;
    if (myMemoryCode(fromTag || 'en-IN') === myMemoryCode(target)) return raw;
    try {
      const tr = await translateText(raw, fromTag || 'en-IN', target);
      return tr && tr.trim() ? tr.trim() : raw;
    } catch (e) {
      return raw;
    }
  }

  async function speakLocalized(text, fromTag, toTag) {
    const target = toTag || voiceReplyLang();
    const spoken = await localizedText(text, fromTag, target);
    speakText(spoken, target);
    return spoken;
  }

  function detectLanguage(text) {
    const s = String(text || '');
    const scripts = [
      [/[\u0900-\u097F]/, 'hi-IN'], [/[\u0B80-\u0BFF]/, 'ta-IN'],
      [/[\u0C00-\u0C7F]/, 'te-IN'], [/[\u0C80-\u0CFF]/, 'kn-IN'],
      [/[\u0D00-\u0D7F]/, 'ml-IN'], [/[\u0A80-\u0AFF]/, 'gu-IN'],
      [/[\u0A00-\u0A7F]/, 'pa-IN'], [/[\u0600-\u06FF]/, 'ur-IN'],
      [/[\u0980-\u09FF]/, els.customerLang && els.customerLang.value === 'as-IN' ? 'as-IN' : 'bn-IN'],
      [/[\u0B00-\u0B7F]/, 'or-IN']
    ];
    for (const [re, tag] of scripts) {
      if (re.test(s)) return tag;
    }
    if (/\b(namak|cheeni|doodh|dal|chawal|aata|tel|pyaaz|mujhe|chahiye|aadha|packet)\b/i.test(s) &&
        els.customerLang && myMemoryCode(els.customerLang.value) !== 'en') {
      return els.customerLang.value;
    }
    return 'en-IN';
  }

  function setTranslatorStatus(ok, detail) {
    translatorOnline = ok;
    if (!els.translatorStatus) return;
    els.translatorStatus.classList.toggle('off', ok === false);
    els.translatorStatus.classList.toggle('busy', ok === null);
    els.translatorStatus.textContent = ok === false
      ? 'Translator: demo phrases (MyMemory offline)'
      : ok === null ? 'Translator: MyMemory…' : 'Translator: MyMemory online';
    if (detail) els.translatorStatus.title = 'MyMemory ' + detail;
  }

  function fallbackTranslate(text, from, to) {
    const key = normalizeSpeech(text);
    const toCode = myMemoryCode(to);
    const dict = {
      'mujhe do packet parle-g aur aadha kilo cheeni chahiye': {
        ta: 'எனக்கு இரண்டு பார்லே-ஜி பாக்கெட் மற்றும் அரை கிலோ சர்க்கரை வேண்டும்.',
        en: 'I need two packets of Parle-G and half a kilo of sugar.'
      },
      'irukku, kaalai ku vanthu eduthukkonga': {
        hi: 'हां है, सुबह आकर ले जाइए।',
        en: 'Yes, come in the morning and collect it.'
      },
      'namak': { en: 'salt' }, 'cheeni': { en: 'sugar' }, 'doodh': { en: 'milk' },
      'pyaaz': { en: 'onion' }, 'aata': { en: 'atta' }, 'tel': { en: 'oil' },
      'chawal': { en: 'rice' }, 'do': { en: 'two' }, 'aadha': { en: 'half' }
    };
    const row = dict[key];
    return (row && row[toCode]) || text;
  }

  async function translateViaCustomEndpoint(text, from, to) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 9000);
    try {
      const r = await fetch(window.WOSOV_TRANSLATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, source: from, target: to, lang: from }),
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!r || !r.ok) return '';
      const j = await r.json().catch(() => null);
      return j ? (j.translatedText || j.text || j.translation || j.translated_text || '') : '';
    } finally {
      clearTimeout(timer);
    }
  }

  async function translateText(text, fromTag, toTag) {
    const raw = String(text || '').trim();
    if (!raw) return raw;
    const from = myMemoryCode(fromTag);
    const to = myMemoryCode(toTag);
    if (from === to) return raw;
    const key = from + '>' + to + ':' + raw;
    if (translationCache.has(key)) return translationCache.get(key);
    setTranslatorStatus(null, from + ' → ' + to);
    let result = '';
    try {
      if (window.WOSOV_TRANSLATE_URL) {
        result = await translateViaCustomEndpoint(raw, from, to);
      } else if (window.AndroidBridge && typeof window.AndroidBridge.translate === 'function') {
        result = window.AndroidBridge.translate(raw, from, to) || '';
      } else {
        const url = MYMEMORY_ENDPOINT + '?q=' + encodeURIComponent(raw) + '&langpair=' + encodeURIComponent(from + '|' + to);
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 9000);
        try {
          const r = await fetch(url, { signal: ctrl ? ctrl.signal : undefined });
          if (r && r.ok) {
            const j = await r.json().catch(() => null);
            if (j && j.responseStatus === 200 && j.responseData && j.responseData.translatedText) {
              result = j.responseData.translatedText;
            }
          }
        } finally {
          clearTimeout(timer);
        }
      }
    } catch (e) {
      result = '';
    }
    const clean = String(result || '').trim();
    if (clean && !/^MYMEMORY WARNING/i.test(clean)) {
      if (translationCache.size > 200) translationCache.delete(translationCache.keys().next().value);
      translationCache.set(key, clean);
      setTranslatorStatus(true, from + ' → ' + to);
      return clean;
    }
    setTranslatorStatus(false, from + ' → ' + to + ' (fallback)');
    const fb = fallbackTranslate(raw, from, to);
    translationCache.set(key, fb);
    return fb;
  }
  window.wosovTranslate = translateText;
  window.wosovDetectLanguage = detectLanguage;

  function stripJson(text) {
    let s = String(text || '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start >= 0 && end > start) s = s.slice(start, end + 1);
    return s;
  }

  function matchStockItem(ref) {
    if (!ref) return null;
    const id = String(ref.id || '').trim().toLowerCase();
    const name = String(ref.name || ref || '').trim().toLowerCase();
    if (!id && !name) return null;
    return state.stock.find(it =>
      (id && String(it.id).toLowerCase() === id) ||
      (name && String(it.name).toLowerCase() === name)
    ) || null;
  }

  function buildCanonicalCommand(parsed, raw) {
    const items = (parsed.items || [])
      .map(ref => {
        const it = matchStockItem(ref);
        const qty = Number(ref && ref.qty);
        return it ? { item: it, qty: isFinite(qty) && qty > 0 ? qty : 1 } : null;
      })
      .filter(Boolean);
    const list = items.map(x => `${x.qty} ${x.item.name}${x.item.unitType === 'packet' ? ' packet(s)' : ''}`).join(' and ');
    const intent = String(parsed.intent || '').toLowerCase();
    if (intent === 'bill' && list) return 'Bill ' + list + (parsed.payment ? ', ' + parsed.payment : '');
    if (intent === 'damage' && list) return 'Mark ' + list + ' damaged today';
    if (intent === 'stock') return 'show stock';
    if (intent === 'alerts') return 'read alerts';
    if (intent === 'sales') return 'show sales';
    if (intent === 'orders') return 'show orders';
    if (intent === 'commands') return 'list commands';
    if (intent === 'help') return 'help';
    if (intent === 'chat' || intent === 'unknown') return String(parsed.ownerText || parsed.customerReply || raw || '').trim() || raw;
    return String(parsed.ownerText || raw || '').trim() || raw;
  }

  function buildOnDevicePrompt(raw, sourceLang) {
    const catalog = state.stock.map(it => ({
      id: it.id,
      name: it.name,
      unit: it.unitType,
      synonyms: it.synonyms || []
    }));
    const system = [
      'You are the assistant for WOSOV, a voice assistant for an Indian kirana shop.',
      'The customer originally spoke this language tag: ' + sourceLang + '. The text you receive has ALREADY been translated into English; treat it as the customer\'s English message, even when it is a general question.',
      'Supported shop commands: ' + JSON.stringify(commandDb.map(c => ({ id: c.id, intent: c.intent, label: c.label, examples: c.examples, keywords: c.keywords || [] }))) + '.',
      'Return ONLY one JSON object, no markdown, with keys: intent, items, payment, ownerText, customerReply.',
      'intent must be one of: bill, damage, stock, alerts, sales, orders, commands, help, chat, unknown.',
      'If the customer asks what commands are available, set intent "commands".',
      'If the message is a general question, small talk, or anything that is not a shop task, set intent "chat" and answer it helpfully and briefly. Do NOT refuse and do NOT redirect to shop work. Never claim you performed a shop action.',
      'Use intent "unknown" only when the message is empty or truly meaningless; then ask the customer to repeat it.',
      'items must use ONLY these stock ids/names: ' + JSON.stringify(catalog) + '.',
      'Each item must be {"id":"...","name":"...","qty":number}. Never invent a product.',
      'payment must be "UPI", "Cash", or "".',
      'ownerText must be a short English summary of what the customer said, or of your answer when intent is "chat".',
      'customerReply must be one short natural answer in ' + sourceLang + ', addressed to the customer, polite, never English unless ' + sourceLang + ' is English; for "chat" give the actual answer, not a refusal.'
    ].join(' ');
    return system + '\nCustomer said (translated to English): ' + raw;
  }

  function askOnDeviceLlm(raw, sourceLang) {
    if (!onDeviceReady || !window.AndroidBridge || typeof window.AndroidBridge.askOnDeviceLlm !== 'function') {
      return Promise.resolve(null);
    }
    const prompt = buildOnDevicePrompt(raw, sourceLang);
    return new Promise(resolve => {
      const id = 'llm-' + (++onDeviceSeq);
      const timer = setTimeout(() => {
        onDeviceCallbacks.delete(id);
        setOnDeviceStatus('On-device AI: timed out — local answers', false);
        resolve(null);
      }, ON_DEVICE_TIMEOUT_MS);
      onDeviceCallbacks.set(id, { resolve, timer });
      try {
        window.AndroidBridge.askOnDeviceLlm(prompt, id);
      } catch (e) {
        clearTimeout(timer);
        onDeviceCallbacks.delete(id);
        resolve(null);
      }
    });
  }

  function looksLikeShopCommand(text) {
    const lower = normalizeSpeech(text);
    const raw = String(text || '');
    if (localIntentFromText(text)) return true;
    if (/\b(commands?|list commands?|what commands?|command list|saved commands?|db|database|कमांड|आदेश|கட்டளை|கட்டளைகள்)\b/.test(lower) || /कमांड|आदेश|கட்டளை/.test(raw)) return true;
    if (/\b(help|what can you do|what all|features|capabilities|madad|sahay|udavi|உதவி|உதவுங்கள்)\b/.test(lower) || /मदद|सहाय|உதवी/.test(raw)) return true;
    if (/\b(stock|inventory|maal|bhandar|सामान|பொருள்|கையிருப்பு|கிரயபொருள்)\b/.test(lower) || /स्टॉक|सामान/.test(raw)) return true;
    if (/\b(sales|shrink)\b/.test(lower) && !/\b(damage|damaged|kharab)\b/.test(lower)) return true;
    if (/\b(orders|suppliers|ऑर्डर|ஆர்டர்|vendor)\b/.test(lower)) return true;
    if (/\b(alert|warning|alerts|चेतावनी|எச்சரிக்கை|अलर्ट)\b/.test(lower) || /எச்சரிக்கை/.test(raw)) return true;
    if (/\b(bill|invoice|bech|bikri|vendu|bill pann|bill pannu|பில்|ரசீது|बिल|कितना|देना)\b/.test(lower) || /बिल|कितना हुआ|देना है/.test(raw) || /பில்|கணக்கு|எத்தனை/.test(raw)) return true;
    if (/\b(damaged|damage|kharab|tuta|toota|kharaab|சேதம்|சிதைந்த|அழுக)\b/.test(lower) || /खराब|टूटा|सड़/.test(raw) || /சேதம்/.test(raw)) return true;
    if (/\b(reorder|low stock|expire|expiry|समाप्त|காலாவதி|குறைவு)\b/.test(lower)) return true;
    if (paymentModeFromText(raw)) return true;
    const hasQtyWord = /\d|दो|तीन|चार|पांच|आधा|अर्ध|पाव|एक|dedh|ढाई|ஓன்று|இரண்டு|மூன்று|நான்கு|ஐந்து|அரை|கால்/.test(lower) || /\d/.test(raw);
    const hasProdHint = /\b(salt|namak|uppu|नमक|உப்பு|dal|daal|toor|arhar|thuvar|दाल|பருப்பு|rice|chawal|arisi|ponni|चावल|அரிசி|milk|doodh|paal|பால்|parle|biscuit|onion|pyaaz|vengayam|विंगय|वெங்காயம்|atta|aata|maavu|आटा|மாவு|oil|tel|ennai|तेल|எண்ணெய்|sugar|cheeni|sakkarai|चीनी|சர்க்கரை|amul|aavin)\b/.test(lower) || /नमक|दाल|चावल|दूध|प्याज|आटा|तेल|चीनी|परले|बिस्कुट/.test(raw) || /உப்பு|பருப்பு|அரிசி|பால்|வெங்காயம்|மாவு|எண்ணெய்|சர்க்கரை|பிஸ்கட்/.test(raw);
    return (hasQtyWord && hasProdHint) || hasProdHint;
  }

  function offlineChatAnswer(raw, sourceLang) {
    const lower = normalizeSpeech(raw || '').toLowerCase();
    if (/^(hi|hello|hey|namaste|vanakkam|good morning|good afternoon|good evening)\b/.test(lower)) {
      return { answer: 'Hello! How can I help you today?', reply: 'Hello! How can I help you today?' };
    }
    if (/how are you/.test(lower) || /कैसे हो|எப்படி இருக்கிறீர்கள்/.test(raw)) {
      return { answer: 'I am working well and ready to help.', reply: 'I am working well and ready to help.' };
    }
    if (/\b(thanks?|thank you)\b/.test(lower) || /धन्यवाद|நன்றி/.test(raw)) {
      return { answer: 'You are welcome.', reply: 'You are welcome.' };
    }
    if (/who are you|what are you|your name|what is your name/.test(lower) || /तुम कौन हो|நீங்கள் யார்/.test(raw)) {
      return { answer: 'I am WOSOV, your kirana shop voice assistant.', reply: 'I am WOSOV, your kirana shop voice assistant.' };
    }
    if (/what can you do|help me|your capabilities/.test(lower)) {
      return { answer: 'I can bill items, mark damage, check stock, read alerts, show sales and orders, and list saved commands.', reply: 'I can bill items, mark damage, check stock, read alerts, show sales and orders, and list saved commands.' };
    }
    if (/weather|temperature|rain/.test(lower) || /मौसम|வானிலை/.test(raw)) {
      return { answer: 'I do not have live weather data here, but I can still help with your shop.', reply: 'I do not have live weather data here, but I can still help with your shop.' };
    }
    if (/\btime\b|\bdate\b/.test(lower) || /समय|तारीख|நேரம்|தேதி/.test(raw)) {
      return { answer: 'I cannot read the live clock here, but I can help with shop work.', reply: 'I cannot read the live clock here, but I can help with shop work.' };
    }
    return {
      answer: 'I heard: "' + raw + '". On-device AI is not available here, so I am answering locally. I can bill items, check stock, mark damage, read alerts, show orders, or list commands.',
      reply: 'I heard you. On-device AI is not available here, so I am answering locally. I can help with shop work.'
    };
  }

  function findItemBySpeech(text) {
    const t = normalizeSpeech(text);
    const candidates = state.stock.filter(it => {
      const nm = it.name.toLowerCase();
      if (t.includes(nm) || nm.split(' ').some(w => w.length > 2 && t.includes(w))) return true;
      if ((it.synonyms || []).some(s => t.includes(String(s).toLowerCase()))) return true;
      return false;
    });
    if (/\bmilk\b/.test(t) && !/\bamul\b/.test(t) && !/\baavin\b/.test(t) && candidates.some(c => /milk/i.test(c.name))) {
      return { needsClarification: 'milk' };
    }
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1) {
      // prefer explicit brand words
      const amul = candidates.find(c => /amul/i.test(c.name));
      const aavin = candidates.find(c => /aavin/i.test(c.name));
      if (/\bamul\b/.test(t) && amul) return amul;
      if (/\baavin\b/.test(t) && aavin) return aavin;
      return candidates[0];
    }
    return null;
  }

  function parseQty(text, item) {
    let scoped = String(text || '');
    if (item && item.name) {
      const idx = scoped.toLowerCase().indexOf(item.name.toLowerCase());
      if (idx >= 0) {
        const before = scoped.slice(Math.max(0, idx - 60), idx);
        const after = scoped.slice(idx, idx + item.name.length + 60);
        const sep = /,| und | और | aur |\band\b/i;
        const bParts = before.split(sep);
        const aParts = after.split(sep);
        scoped = (bParts[bParts.length - 1] || '') + (aParts[0] || '');
      }
    }
    const t = normalizeSpeech(scoped);
    const raw = scoped + '';
    let qty = 1;
    const numWords = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,do:2,teen:3,char:4,paanch:5,panch:5,ek:1,dui:2,tin:3,dus:10,दो:2,तीन:3,चार:4,पांच:5,पाँच:5,एक:1,दस:10,இரண்டு:2,மூன்று:3,நான்கு:4,ஐந்து:5,ஒன்று:1,பத்து:10,இரண்டு:2 };
    for (const [w,n] of Object.entries(numWords)) {
      try { if (t.includes(w) || raw.includes(w)) { qty = n; break; } } catch(e){}
    }
    const digitMatch = (t + ' ' + raw).match(/(\d+(?:\.\d+)?)/);
    if (digitMatch) qty = parseFloat(digitMatch[1]);
    if (/\b(half|aadha|adha|ara|adai|அரை|அரைக்கிலோ|ardha|अर्धा|आधा)\b/.test(t) || /आधा|अर्ध/.test(raw) || /அரை/.test(raw)) {
      if (/\b(paav|quarter|கால்)\b/.test(t) || /क्वार्टर/.test(raw)) qty = 0.25;
      else qty = 0.5;
    }
    if (item && item.unitType === 'packet') {
      const packMatch = (t + ' ' + raw).match(/(\d+)\s*(packet|packets|pkt|pack|பாக்கெட்|पैकेट)/i);
      if (packMatch) qty = parseInt(packMatch[1], 10);
    }
    if (!isFinite(qty) || qty <= 0) qty = 1;
    return qty;
  }

  function stopActiveRecognition() {
    try { if (recognizer) recognizer.abort(); } catch (e) {}
    if (webMicStartTimer) clearTimeout(webMicStartTimer);
    webMicStartTimer = null;
    webMicActive = false;
    webMicStarting = false;
  }

  function releaseSpeech(token) {
    if (token !== speechToken || !speaking) return;
    if (speechFinishTimer) { clearTimeout(speechFinishTimer); speechFinishTimer = null; }
    speaking = false;
    setMicState('idle');
    scheduleHandsfreeRestart(POST_SPEECH_DELAY_MS);
  }

  function speakText(text, lang) {
    stopHandsfreeRestart();
    const token = ++speechToken;
    if (speechFinishTimer) { clearTimeout(speechFinishTimer); speechFinishTimer = null; }
    speaking = true;
    stopActiveRecognition();
    lastSpokenText = String(text || '');
    const fallbackDelay = Math.min(15000, lastSpokenText.length * 90 + 1200);
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.speak === 'function') {
        setMicState('speaking');
        window.AndroidBridge.speak(text, lang || 'en-IN');
        speechFinishTimer = setTimeout(() => releaseSpeech(token), fallbackDelay);
        return;
      }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || 'en-IN';
      u.rate = 0.95;
      window.speechSynthesis.cancel();
      u.onend = () => releaseSpeech(token);
      u.onerror = () => releaseSpeech(token);
      window.speechSynthesis.speak(u);
      setMicState('speaking');
      speechFinishTimer = setTimeout(() => releaseSpeech(token), fallbackDelay);
    } catch (e) {
      console.warn('TTS not available', e);
      releaseSpeech(token);
    }
  }

  window.onAndroidSpeechDone = function (text) {
    if (text && text !== lastSpokenText) return;
    releaseSpeech(speechToken);
  };

  function setMicState(stateName) {
    els.micBtn.classList.remove('idle','listening','card','speaking');
    if (stateName === 'starting') {
      els.micBtn.classList.add('idle');
      els.micLabel.textContent = 'Starting microphone...';
      els.micHint.textContent = 'Waiting for browser speech recognition';
      els.voiceStateText.textContent = 'Starting microphone';
    } else if (stateName === 'listening') {
      els.micBtn.classList.add('listening');
      els.micLabel.textContent = 'Listening...';
      els.micHint.textContent = handsfreeMode ? 'Hands-free on: speak anytime' : 'Mic button: speak now';
      els.voiceStateText.textContent = handsfreeMode ? 'Hands-free listening' : 'Listening';
    } else if (stateName === 'card') {
      els.micBtn.classList.add('card');
      els.micLabel.textContent = 'Confirm on card';
      els.micHint.textContent = 'Say “confirm”/“pay” or “cancel” to finish the card';
      els.voiceStateText.textContent = 'Awaiting confirmation';
    } else if (stateName === 'speaking') {
      els.micBtn.classList.add('speaking');
      els.micLabel.textContent = 'Speaking';
      els.micHint.textContent = 'WOSOV replying (phone speaker)';
      els.voiceStateText.textContent = 'Speaking';
    } else {
      els.micBtn.classList.add('idle');
      const hasNativeMic = !!(window.AndroidBridge && typeof window.AndroidBridge.startListening === 'function');
      if (handsfreeMode && !hasNativeMic && !webMicEnabledByUser) {
        els.micLabel.textContent = recognizer ? 'Tap mic to start' : 'Speech recognition unavailable';
        els.micHint.textContent = recognizer
          ? 'Your browser needs a tap before it can listen. Tap the mic and allow access.'
          : 'Try Chrome or Edge, or use the text box.';
      } else if (handsfreeMode && !hasNativeMic) {
        els.micLabel.textContent = 'Mic paused';
        els.micHint.textContent = 'Tap the mic to retry listening.';
      } else {
        els.micLabel.textContent = handsfreeMode ? 'Hands-free on' : 'Push to talk';
        els.micHint.textContent = handsfreeMode ? 'Say “Hey Kirana…” — always listening' : 'Tap the mic button to speak';
      }
      els.voiceStateText.textContent = 'Mic idle';
    }
  }

  // Voice recognition (Web Speech API)
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognizer = null;
  if (SpeechRecognition) {
    recognizer = new SpeechRecognition();
    recognizer.continuous = false;
    recognizer.interimResults = false;
    recognizer.maxAlternatives = 1;
  }

  function showVoiceCard(title, body, actionsHtml) {
    pendingConfirm = null;
    pendingPayment = null;
    // switch to Voice tab so user sees the card
    const voiceTab = document.querySelector('[data-tab="voice"]');
    const voicePanel = document.getElementById('tab-voice');
    if (voiceTab && voicePanel) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      voiceTab.classList.add('active');
      voicePanel.classList.add('active');
    }
    els.voiceCardTitle.textContent = title;
    els.voiceCardBody.innerHTML = body;
    els.voiceCardActions.innerHTML = actionsHtml || '<div class="muted" style="font-weight:700">No actions here. Speak again or use tabs.</div>';
    // force scroll to card on mobile
    setTimeout(() => {
      const vc = document.getElementById('voiceCard');
      if (vc && vc.scrollIntoView) vc.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    setMicState('card');
  }

  function showWebMicError(error) {
    const code = String(error || 'unknown');
    let detail = `Speech recognition failed (${code}). Check your browser microphone and speech settings, then retry.`;
    if (/not-allowed|service-not-allowed|permission/i.test(code)) {
      detail = 'Microphone access is blocked for this site. Allow it in the browser site settings, then tap Try again.';
    } else if (/network/i.test(code)) {
      detail = 'The browser speech service is unavailable. Check your internet connection, then try Chrome or Edge if you are using Brave.';
    } else if (/audio-capture|notfound|not-found/i.test(code)) {
      detail = 'No microphone input is available. Check that a microphone is connected and enabled in Windows sound settings.';
    } else if (/unsupported/i.test(code)) {
      detail = 'This browser does not support speech recognition. Try Chrome or Edge, or use the text input.';
    } else if (/no-speech/i.test(code)) {
      detail = 'No speech was detected. Move closer to the microphone and try again.';
    } else if (/start-timeout/i.test(code)) {
      detail = 'The browser did not start its speech service. Try Chrome or Edge, check your internet connection, then retry.';
    }
    showVoiceCard(
      'Microphone / speech error',
      detail,
      '<button class="btn primary small" id="vcMicRetry">Try again</button> <button class="btn secondary small" id="vcClose">Close</button>'
    );
    setMicState('idle');
    document.getElementById('vcMicRetry')?.addEventListener('click', () => startNativeListening(true));
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard('Microphone is idle. Tap the mic to try again.'));
  }

  async function ensureWebMicPermission() {
    if (webMicPermissionGranted) return true;
    if (webMicPermissionRequest) return false;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      showWebMicError('unsupported');
      return false;
    }
    webMicPermissionRequest = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      webMicPermissionGranted = true;
      return true;
    } catch (error) {
      showWebMicError(error && error.name ? error.name : error);
      return false;
    } finally {
      webMicPermissionRequest = false;
    }
  }

  function clearVoiceCard(msg) {
    pendingConfirm = null;
    pendingPayment = null;
    els.voiceCardTitle.textContent = 'Ready';
    els.voiceCardBody.textContent = msg || 'Press the mic and speak. WOSOV will draft actions for your confirmation.';
    els.voiceCardActions.innerHTML = '';
    setMicState('idle');
  }

  function setPendingConfirm(confirmFn, cancelFn) {
    pendingConfirm = { confirmFn, cancelFn };
  }

  function setPendingPayment(text) {
    pendingPayment = { text };
  }

  function handlePendingVoiceResponse(raw) {
    const t = normalizeSpeech(raw);
    const pay = paymentModeFromText(raw);
    if (pay && (pendingPayment || lastBillDraftText) && t.split(/\s+/).length <= 4) {
      const text = (pendingPayment && pendingPayment.text) || lastBillDraftText;
      pendingPayment = null;
      handleBillingIntent(text + ' ' + pay);
      return true;
    }
    if (pendingPayment) {
      if (/\b(upi|gpay|phonepe|paytm|google pay)\b/.test(t) || /यूपीआई|யூபிஐ/.test(raw)) {
        const text = pendingPayment.text;
        pendingPayment = null;
        handleBillingIntent(text + ' UPI');
        return true;
      }
      if (/\b(cash|nagad|rokda|paisa)\b/.test(t) || /नकद|कैश|ரொக்கம்|பணம்/.test(raw)) {
        const text = pendingPayment.text;
        pendingPayment = null;
        handleBillingIntent(text + ' cash');
        return true;
      }
    }
    if (pendingConfirm) {
      const yes = /\b(confirm|confirmed|yes|yeah|ok|okay|haan|ha|sahi|jee|done|approve|approved|pay|paid|finish|final|do it)\b/.test(t)
        || /हाँ|हां|ठीक|सही|स्वीकार|पक्का|भुगतान|पे करो|पे करें|ஆம்|சரி|உறுதி|பணம் செலுத்து/.test(raw);
      const no = /\b(cancel|no|nahi|stop|reject|back|exit)\b/.test(t) || /नहीं|रद्द|वापस|வேண்டாம்|ரத்து|இல்லை|திரும்ப/.test(raw);
      if (yes || no) {
        const fn = yes ? pendingConfirm.confirmFn : pendingConfirm.cancelFn;
        pendingConfirm = null;
        fn();
        return true;
      }
    }
    return false;
  }

  function assistantSay(key, vars) {
    const lang = voiceReplyLang();
    const map = {
      stock_opened: { 'en-IN': 'Showing stock.', 'hi-IN': 'स्टॉक दिखा रहा हूँ।', 'ta-IN': 'பொருள் பட்டியல் காட்டப்படுகிறது.', 'te-IN': 'స్టాక్ చూపిస్తున్నాను.', 'kn-IN': 'ಸ್ಟಾಕ್ ತೋರಿಸುತ್ತಿದ್ದೇನೆ.', 'ml-IN': 'സ്റ്റോക്ക് കാണിക്കുന്നു.', 'mr-IN': 'स्टॉक दाखवत आहे.', 'bn-IN': 'স্টক দেখাচ্ছি।', 'gu-IN': 'સ્ટોક બતાવી રહ્યો છું.', 'pa-IN': 'ਸਟਾਕ ਦਿਖਾ ਰਿਹਾ ਹਾਂ।', 'ur-IN': 'اسٹاک دکھا رہا ہوں۔', 'or-IN': 'ଷ୍ଟକ ଦେଖାଉଛି।', 'as-IN': 'ষ্টক দেখুওৱা হৈছে।' },
      not_found: { 'en-IN': 'I could not find those items. Please say clearly.', 'hi-IN': 'मुझे ये सामान नहीं मिला। कृपया साफ़ बोलें।', 'ta-IN': 'பொருட்கள் கிடைக்கவில்லை. தெளிவாக சொல்லுங்கள்.', 'te-IN': 'వస్తువులు దొరకలేదు. స్పష్టంగా చెప్పండి.', 'kn-IN': 'ಸರಕು ಸಿಕ್ಕಿಲ್ಲ. ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ.', 'ml-IN': 'ഇനങ്ങൾ കണ്ടെത്താനായില്ല. വ്യക്തമായി പറയുക.', 'mr-IN': 'सामान सापडले नाही. स्पष्ट बोला.', 'bn-IN': 'পণ্য পাওয়া যায়নি। স্পষ্টভাবে বলুন।', 'gu-IN': 'વસ્તુઓ મળી નથી. સ્પષ્ટ બોલો.', 'pa-IN': 'ਸਾਮਾਨ ਨਹੀਂ ਮਿਲਿਆ। ਸਪਸ਼ਟ ਬੋਲੋ।', 'ur-IN': 'آئٹمز نہیں ملے۔ واضح بولیں۔', 'or-IN': 'ଜିନିଷ ମିଳିଲା ନାହିଁ। ସ୍ପଷ୍ଟ କୁହନ୍ତୁ।', 'as-IN': 'সামগ্রী পোৱা নগ’ল। স্পষ্টকৈ কওক।' },
      need_items: { 'en-IN': 'Please tell me item name and quantity.', 'hi-IN': 'कृपया सामान और मात्रा बताएं।', 'ta-IN': 'பெயரும் அளவும் சொல்லுங்கள்.', 'te-IN': 'పేరు మరియు పరిమాణం చెప్పండి.', 'kn-IN': 'ಹೆಸರು ಮತ್ತು ಪ್ರಮಾಣ ಹೇಳಿ.', 'ml-IN': 'പേരും അളവും പറയുക.', 'mr-IN': 'नाव आणि प्रमाण सांगा.', 'bn-IN': 'নাম ও পরিমাণ বলুন।', 'gu-IN': 'નામ અને જથ્થો કહો.', 'pa-IN': 'ਨਾਮ ਤੇ ਮਾਤਰਾ ਦੱਸੋ।', 'ur-IN': 'نام اور مقدار بتائیں۔', 'or-IN': 'ନାମ ଓ ପରିମାଣ କୁହନ୍ତୁ।', 'as-IN': 'নাম আৰু পৰিমাণ কওক।' },
      payment_q: { 'en-IN': 'UPI or cash?', 'hi-IN': 'यूपीआई या नकद?', 'ta-IN': 'யூபிஐயா அல்லது பணமா?', 'te-IN': 'యూపీఐ లేదా నగదు?', 'kn-IN': 'ಯುಪಿಐ ಅಥವಾ ನಗದು?', 'ml-IN': 'യുപിഐയോ ക്യാഷോ?', 'mr-IN': 'युपीआय की रोख?', 'bn-IN': 'ইউপিআই নাকি নগদ?', 'gu-IN': 'યુપીઆઈ કે રોકડ?', 'pa-IN': 'ਯੂਪੀਆਈ ਜਾਂ ਨਕਦ?', 'ur-IN': 'یوپی آئی یا کیش؟', 'or-IN': 'ୟୁପିଆଇ କିମ୍ବା ନଗଦ?', 'as-IN': 'ইউপিআই নে নগদ?' },
      confirm_hint: { 'en-IN': 'Please confirm on screen.', 'hi-IN': 'कृपया स्क्रीन पर पुष्टि करें।', 'ta-IN': 'திரையில் உறுதிப்படுத்துங்கள்.', 'te-IN': 'స్క్రీన్‌పై నిర్ధారించండి.', 'kn-IN': 'ಸ್ಕ್ರೀನ್‌ನಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.', 'ml-IN': 'സ്ക്രീനിൽ സ്ഥിരീകരിക്കുക.', 'mr-IN': 'स्क्रीनवर निश्चित करा.', 'bn-IN': 'স্ক্রিনে নিশ্চিত করুন।', 'gu-IN': 'સ્ક્રીન પર પુષ્ટિ કરો.', 'pa-IN': 'ਸਕ੍ਰੀਨ ਤੇ ਪੁਸ਼ਟੀ ਕਰੋ।', 'ur-IN': 'اسکرین پر تصدیق کریں۔', 'or-IN': 'ସ୍କ୍ରିନରେ ନିଶ୍ଚିତ କରନ୍ତୁ।', 'as-IN': 'স্ক্ৰীনত নিশ্চিত কৰক।' },
      sale_done: { 'en-IN': 'Sale completed.', 'hi-IN': 'बिक्री पूरी हुई।', 'ta-IN': 'விற்பனை முடிந்தது.', 'te-IN': 'అమ్మకం పూర్తయింది.', 'kn-IN': 'ಮಾರಾಟ ಪೂರ್ಣವಾಯಿತು.', 'ml-IN': 'വിൽപ്പന പൂർത്തിയായി.', 'mr-IN': 'विक्री पूर्ण झाली.', 'bn-IN': 'বিক্রয় সম্পন্ন।', 'gu-IN': 'વેચાણ પૂર્ણ.', 'pa-IN': 'ਵਿਕਰੀ ਪੂਰੀ।', 'ur-IN': 'فروخت مکمل۔', 'or-IN': 'ବିକ୍ରୟ ସମ୍ପୂର୍ଣ୍ଣ।', 'as-IN': 'বিক্ৰী সম্পূৰ্ণ।' },
      listening: { 'en-IN': 'Yes, I am listening.' },
      speak_up: { 'en-IN': 'Please speak up and move nearer.' },
      opened_sales: { 'en-IN': 'Opened sales and shrinkage.' },
      opened_orders: { 'en-IN': 'Opened orders and suppliers.' },
      damage_done: { 'en-IN': 'Marked as damaged.' },
      saved: { 'en-IN': 'Saved.' },
      cancelled: { 'en-IN': 'Cancelled.' },
      undo_done: { 'en-IN': 'Last action undone.' },
      order_saved: { 'en-IN': 'Customer order saved.' },
      help: { 'en-IN': 'You can say: Bill items with UPI or cash. Mark items damaged. Say read alerts. Say show stock, show sales, show orders.' },
      off_topic: { 'en-IN': 'Sorry, I can only help with shop work. Please ask me to bill items, check stock, mark damage, read alerts, or list commands.' },
      commands: { 'en-IN': 'Here are the shop commands.' },
      voice_confirm: { 'en-IN': 'Confirmed.' },
      voice_cancel: { 'en-IN': 'Cancelled.' },
      not_sure: { 'en-IN': 'I did not understand. Say help for options.', 'hi-IN': 'समझ नहीं आया। मदद के लिए मदद बोलें।', 'ta-IN': 'புரியவில்லை. உதவி என்று சொல்லுங்கள்.', 'te-IN': 'అర్థం కాలేదు. సహాయం అనండి.', 'kn-IN': 'ಅರ್ಥವಾಗಲಿಲ್ಲ. ಸಹಾಯ ಎಂದು ಹೇಳಿ.', 'ml-IN': 'മനസ്സിലായില്ല. സഹായം എന്ന് പറയുക.', 'mr-IN': 'समजले नाही. मदत म्हणा.', 'bn-IN': 'বুঝিনি। সাহায্য বলুন।', 'gu-IN': 'સમજાયું નથી. મદદ કહો.', 'pa-IN': 'ਸਮਝ ਨਹੀਂ ਆਇਆ। ਮਦਦ ਬੋਲੋ।', 'ur-IN': 'سمجھ نہیں آیا۔ مدد کہیں۔', 'or-IN': 'ବୁଝିଲି ନାହିଁ। ସାହାଯ୍ୟ କୁହନ୍ତୁ।', 'as-IN': 'বুজি পালো নে। সহায় কওক।' }
    };
    const langMap = map[key] || map.not_sure;
    const displayMsg = (typeof vars === 'string' && vars.trim()) ? vars.trim() : ((langMap && langMap['en-IN']) || 'OK');
    const localized = langMap && langMap[lang];
    const queued = pendingCustomerReply.trim();
    pendingCustomerReply = '';
    if (queued) {
      speakText(queued, lang);
    } else if (localized) {
      speakText(localized, lang);
    } else {
      speakLocalized(displayMsg, 'en-IN', lang);
    }
    return displayMsg;
  }

  function handleVoiceCommand(text, displayText) {
    const lower = normalizeSpeech(text);
    const raw = (text || '') + '';
    if (els.heardText) els.heardText.textContent = displayText || text;

    const payFallback = paymentModeFromText(raw);
    if (payFallback && lastBillDraftText && lower.split(/\s+/).length <= 4) {
      const draft = lastBillDraftText;
      lastBillDraftText = '';
      handleBillingIntent(draft + ' ' + payFallback);
      return;
    }
    const localIntent = localIntentFromText(text);
    if (localIntent === 'commands') { showCommandCard(); return; }
    if (localIntent === 'help') { showHelpCard(); return; }
    if (localIntent === 'stock') { switchTab('stock'); assistantSay('stock_opened'); showVoiceCard('Stock', 'Switched to Stock tab.', '<button class="btn secondary" id="vcClose">Done</button>'); document.getElementById('vcClose')?.addEventListener('click',()=>clearVoiceCard()); return; }
    if (localIntent === 'sales') { switchTab('sales'); clearVoiceCard(assistantSay('opened_sales')); return; }
    if (localIntent === 'orders') { switchTab('orders'); clearVoiceCard(assistantSay('opened_orders')); return; }
    if (localIntent === 'alerts') { speakWarningsVoice(); return; }
    if (localIntent === 'bill') { handleBillingIntent(text); return; }
    if (localIntent === 'damage') { handleDamageIntent(text); return; }
    if (/\b(commands?|list commands?|what commands?|command list|saved commands?|db|database|कमांड|आदेश|கட்டளை|கட்டளைகள்)\b/.test(lower) || /कमांड|आदेश|கட்டளை/.test(raw)) { showCommandCard(); return; }
    if (/\b(help|what can you do|what all|features|capabilities|madad|sahay|udavi|உதவி|உதவுங்கள்)\b/.test(lower) || /मदद|सहाय|உதवी/.test(raw)) { showHelpCard(); return; }
    if (/\b(stock|inventory|maal|bhandar|सामान|பொருள்|கையிருப்பு|கிரயபொருள்)\b/.test(lower) || /स्टॉक|सामान/.test(raw)) { switchTab('stock'); assistantSay('stock_opened'); showVoiceCard('Stock', 'Switched to Stock tab.', '<button class="btn secondary" id="vcClose">Done</button>'); document.getElementById('vcClose')?.addEventListener('click',()=>clearVoiceCard()); return; }
    if (/\b(sales|shrink)\b/.test(lower) && !/\b(damage|damaged|kharab)\b/.test(lower)) { switchTab('sales'); clearVoiceCard(assistantSay('opened_sales')); return; }
    if (/\b(orders|suppliers|ऑर्डर|ஆர்டர்|vendor)\b/.test(lower)) { switchTab('orders'); clearVoiceCard(assistantSay('opened_orders')); return; }
    if (/\b(alert|warning|alerts|चेतावनी|எச்சரிக்கை|अलर्ट)\b/.test(lower) || /எச்சரிக்கை/.test(raw)) { speakWarningsVoice(); return; }
    if (/\b(bill|invoice|bech|bikri|vendu|bill pann|bill pannu|பில்|ரசீது|बिल|कितना|देना)\b/.test(lower) || /बिल|कितना हुआ|देना है/.test(raw) || /பில்|கணக்கு|எத்தனை/.test(raw)) { handleBillingIntent(text); return; }
    if (/\b(damaged|damage|kharab|tuta|toota|kharaab|சேதம்|சிதைந்த|அழுக)\b/.test(lower) || /खराब|टूटा|सड़/.test(raw) || /சேதம்/.test(raw)) { handleDamageIntent(text); return; }
    if (/\b(reorder|low stock|expire|expiry|समाप्त|காலாவதி|குறைவு)\b/.test(lower)) { speakWarningsVoice(); return; }
    const hasQtyWord = /\d|दो|तीन|चार|पांच|आधा|अर्ध|पाव|एक|dedh|ढाई|ஓன்று|இரண்டு|மூன்று|நான்கு|ஐந்து|அரை|கால்/.test(lower) || /\d/.test(raw);
    const hasProdHint = /\b(salt|namak|uppu|नमक|உப்பு|dal|daal|toor|arhar|thuvar|दाल|பருப்பு|rice|chawal|arisi|ponni|चावल|அரிசி|milk|doodh|paal|பால்|parle|biscuit|onion|pyaaz|vengayam|विंगय|வெங்காயம்|atta|aata|maavu|आटा|மாவு|oil|tel|ennai|तेल|எண்ணெய்|sugar|cheeni|sakkarai|चीनी|சர்க்கரை|amul|aavin)\b/.test(lower) || /नमक|दाल|चावल|दूध|प्याज|आटा|तेल|चीनी|परले|बिस्कुट/.test(raw) || /உப்பு|பருப்பு|அரிசி|பால்|வெங்காயம்|மாவு|எண்ணெய்|சர்க்கரை|பிஸ்கட்/.test(raw);
    if ((hasQtyWord || /\bdo\b|\btwo\b|\bthree\b/i.test(lower)) && hasProdHint) { handleBillingIntent(text); return; }
    if (hasProdHint) { handleBillingIntent(text); return; }
    assistantSay('off_topic');
    showVoiceCard('Shop commands only', 'I heard: "' + escapeHtml(text) + '". I can help with billing, stock, damage, alerts, orders, or list commands. Say “list commands” to hear the saved catalog.', '<button class="btn secondary" id="vcHelp">Help</button> <button class="btn secondary" id="vcCommands">List commands</button> <button class="btn ghost" id="vcClose">Close</button>');
    document.getElementById('vcHelp')?.addEventListener('click', () => showHelpCard());
    document.getElementById('vcCommands')?.addEventListener('click', () => showCommandCard());
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
  }

  function handleBillingIntent(text) {
    const lower = normalizeSpeech(text);
    const raw = (text || '') + '';
    let payMode = paymentModeFromText(raw);

    const items = [];
    state.stock.forEach(it => {
      const nm = it.name.toLowerCase();
      const hit = lower.includes(nm) || (it.synonyms || []).some(s => lower.includes(String(s).toLowerCase())) || raw.includes(it.name);
      if (hit) {
        const qty = parseQty(text, it);
        items.push({ item: it, qty, lineTotal: +(qty * it.price).toFixed(2) });
      }
    });
    if (items.length === 0) {
      if (/\bsalt\b|नमक|உப்பு/.test(lower) || /नमक/.test(raw)) { const it = state.stock.find(s=>s.id==='s2'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/\bdal\b|toor|arhar|दाल|பருப்பு|thuvar/.test(lower) || /दाल/.test(raw)) { const it = state.stock.find(s=>s.id==='s8'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/parle|biscuit|பிஸ்கட்|parle g/.test(lower) || /परले/.test(raw)) { const it = state.stock.find(s=>s.id==='s5'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/onion|pyaaz|vengayam|प्याज|வெங்காயம்/.test(lower) || /प्याज|வெங்காயம்/.test(raw)) { const it = state.stock.find(s=>s.id==='s10'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/milk|doodh|paal|दूध|பால்/.test(lower) || /दूध|பால்/.test(raw)) {
        const amul = state.stock.find(s=>s.id==='s3'), aavin = state.stock.find(s=>s.id==='s4');
        if (/amul/.test(lower) && amul) { const q=parseQty(text,amul); items.push({item:amul,qty:q,lineTotal:q*amul.price}); }
        else if (/aavin/.test(lower) && aavin) { const q=parseQty(text,aavin); items.push({item:aavin,qty:q,lineTotal:q*aavin.price}); }
        else if (amul) { const q=parseQty(text,amul); items.push({item:amul,qty:q,lineTotal:q*amul.price}); }
      }
      if (/atta|aata|maavu|आटा|மாவு/.test(lower) || /आटा/.test(raw)) { const it=state.stock.find(s=>s.id==='s1'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/sugar|cheeni|sakkarai|चीनी|சர்க்கரை/.test(lower) || /चीनी|சர்க்கரை/.test(raw)) { const it=state.stock.find(s=>s.id==='s9'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/rice|chawal|arisi|ponni|चावल|அரிசி/.test(lower) || /चावल|அரிசி/.test(raw)) { const it=state.stock.find(s=>s.id==='s7'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
      if (/oil|tel|ennai|तेल|எண்ணெய்/.test(lower) || /तेल|எண்ணெய்/.test(raw)) { const it=state.stock.find(s=>s.id==='s6'); if(it){const q=parseQty(text,it); items.push({item:it,qty:q,lineTotal:q*it.price});} }
    }

    if (items.length === 0) {
      showVoiceCard('Could not find items', 'Try saying: “Bill 2 Tata Salt and half kilo Toor Dal, UPI”.', '<button class="btn secondary small" id="vcClose">Close</button>');
      document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
      assistantSay('not_found');
      return;
    }
    if (!payMode) {
      lastBillDraftText = text;
      showVoiceCard('Payment mode?', assistantSay('payment_q') + ' <span class="muted">You can also say “UPI” or “cash”.</span>', '<button class="btn primary small" id="vcUpi">UPI</button> <button class="btn secondary small" id="vcCash">Cash</button>');
      const choosePay = (mode) => { pendingPayment = null; handleBillingIntent(text + ' ' + mode); };
      setPendingPayment(text);
      document.getElementById('vcUpi')?.addEventListener('click', () => choosePay('UPI'));
      document.getElementById('vcCash')?.addEventListener('click', () => choosePay('cash'));
      return;
    }

    const total = items.reduce((a, b) => a + b.lineTotal, 0);
    const linesHtml = items.map(i => `<div>${escapeHtml(i.item.name)} × ${i.qty} = ${formatINR(i.lineTotal.toFixed(0))}</div>`).join('');
    showVoiceCard(
      'Invoice draft (' + payMode + ') — CONFIRM',
      `<div style="font-size:1.2rem"><strong>Total: ${formatINR(total.toFixed(0))}</strong></div><div style="margin-top:8px">${linesHtml}</div><div style="margin-top:12px;padding:10px;border-radius:12px;background:#fff3cd;border:1px solid #f0cf6a;font-weight:800;color:#5a4500">Say “confirm”, “pay”, or tap Confirm & Pay. Nothing saved until confirmed.
</div>`,
      `<button class="btn primary" id="vcConfirmBill" style="font-size:1rem;padding:14px 16px">Confirm & ${payMode === 'UPI' ? 'Pay (Demo)' : 'Cash done'}</button> <button class="btn ghost" id="vcCancelBill" style="font-size:1rem;padding:14px 16px">Cancel</button>`
    );
    const confirmBill = () => {
      pendingConfirm = null;
      if (payMode === 'UPI') simulateUpiPayment(total, items);
      else completeSale(total, items, 'Cash', true);
    };
    const cancelBill = () => clearVoiceCard(assistantSay('cancelled'));
    setPendingConfirm(confirmBill, cancelBill);
    document.getElementById('vcConfirmBill')?.addEventListener('click', confirmBill);
    document.getElementById('vcCancelBill')?.addEventListener('click', cancelBill);
  }

  function simulateUpiPayment(amount, items) {
    showVoiceCard('Waiting for UPI (Soundbox)...', 'Simulating authorised in-store payment event...', '');
    setTimeout(() => {
      const event = { amount: amount, at: new Date().toISOString(), ref: 'UPI' + Math.floor(100000 + Math.random() * 900000) };
      // Compare: must match
      if (Math.abs(event.amount - amount) > 0.01) {
        showVoiceCard('Payment mismatch', `<span style="color:var(--warn);font-weight:700">Mismatch!</span> Invoice ${formatINR(amount)} vs received ${formatINR(event.amount)}. Sale not completed.`, '<button class="btn secondary small" id="vcClose">Close</button>');
        document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
        return;
      }
      completeSale(amount, items, 'UPI', true, event);
    }, 1400);
  }

  function completeSale(total, items, mode, confirmed, payEvent) {
    if (!confirmed) return;
    // update stock
    items.forEach(line => {
      const idx = state.stock.findIndex(s => s.id === line.item.id);
      if (idx >= 0) {
        state.stock[idx].qty = Math.max(0, +(state.stock[idx].qty - line.qty).toFixed(2));
      }
    });
    const sale = {
      id: 'sale_' + Date.now(),
      total,
      mode,
      items: items.map(i => ({ name: i.item.name, qty: i.qty })),
      at: new Date().toLocaleString('en-IN')
    };
    state.salesToday.unshift(sale);
    if (mode === 'UPI') state.upiToday += total;
    else state.cashToday += total;

    addAction(`Sale ${formatINR(total)} via ${mode}`);
    saveState('Sale saved');
    const msgTa = `Payment was made by ${mode}. Stock has been updated.`;
    showVoiceCard('Sale completed', `✅ ${msgTa}<div class="muted" style="margin-top:8px">${payEvent ? 'Soundbox ref: ' + payEvent.ref : 'Cash confirmed by you.'}</div>`, '<button class="btn secondary small" id="vcClose">Done</button>');
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
    speakLocalized(msgTa, 'en-IN', voiceReplyLang());
  }

  function handleDamageIntent(text) {
    const t = normalizeSpeech(text);
    const item = findItemBySpeech(text);
    if (!item || item.needsClarification) {
      showVoiceCard('Which item?', 'Say clearly, e.g. “Mark three Amul Milk packets damaged today”.', '<button class="btn secondary small" id="vcClose">Close</button>');
      document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
      return;
    }
    const qty = parseQty(text, item) || 1;
    const loss = +(qty * item.price).toFixed(2);
    showVoiceCard(
      'Stock shrinkage — NEEDS CONFIRMATION',
      `Mark <strong>${qty} × ${escapeHtml(item.name)}</strong> damaged today.<br>Value: <strong>${formatINR(loss)}</strong><div style="margin-top:12px;padding:10px;border-radius:12px;background:#fff3cd;border:1px solid #f0cf6a;font-weight:800;color:#5a4500">Say “confirm” or tap Confirm. Not saved until you confirm.</div>`,
      `<label style="display:flex;align-items:center;gap:8px;width:100%;margin-bottom:8px"><input type="checkbox" id="flagSupplier"> Flag for Supplier Claim</label>
       <button class="btn primary" id="vcConfirmDamage" style="font-size:1rem;padding:14px 16px">Confirm Damage</button>
       <button class="btn ghost" id="vcCancelDamage" style="font-size:1rem;padding:14px 16px">Cancel</button>`
    );
    const confirmDamage = () => {
      const flagged = document.getElementById('flagSupplier')?.checked || false;
      pendingConfirm = null;
      const rec = { id: 'sh_' + Date.now(), item: item.name, qty, loss, flagged, at: new Date().toLocaleString('en-IN') };
      state.shrinkage.unshift(rec);
      const idx = state.stock.findIndex(s => s.id === item.id);
      if (idx >= 0) state.stock[idx].qty = Math.max(0, +(state.stock[idx].qty - qty).toFixed(2));
      addAction(`Damaged ${qty} ${item.name}`);
      saveState('Shrinkage saved');
      showVoiceCard('Saved', `Shrinkage recorded: ${formatINR(loss)}${flagged ? ' (flagged for supplier claim)' : ''}.`, '<button class="btn secondary" id="vcClose">Done</button>');
      document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
      speakLocalized(`Marked ${qty} ${item.name} damaged.`, 'en-IN', voiceReplyLang());
    };
    const cancelDamage = () => clearVoiceCard(assistantSay('cancelled'));
    setPendingConfirm(confirmDamage, cancelDamage);
    document.getElementById('vcConfirmDamage')?.addEventListener('click', confirmDamage);
    document.getElementById('vcCancelDamage')?.addEventListener('click', cancelDamage);
  }

  function switchTab(tabId) {
    const btn = document.querySelector('[data-tab="' + tabId + '"]');
    if (!btn) return;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    const panel = document.getElementById('tab-' + tabId);
    if (panel) panel.classList.add('active');
  }

  function showHelpCard() {
    const msg = 'You can say: Bill items with UPI or cash. Mark items damaged. Read alerts. Show stock, sales or orders. List commands to hear the saved commands. Confirm by voice by saying confirm, pay, or cancel.';
    const hasWispr = window.AndroidBridge && typeof window.AndroidBridge.isWisprFlowInstalled === 'function' && window.AndroidBridge.isWisprFlowInstalled();
    const wisprNote = hasWispr
      ? '<div style="margin-top:10px;padding:10px;border-radius:10px;background:#edf7ef;border:1px solid #c9e3cf"><b>Wispr Flow detected.</b> Tap <b>Wake Wispr</b>, dictate in your language, then share back to WOSOV (or paste into the box). MyMemory translates your words to English before the command is handled.</div>'
      : '<div style="margin-top:10px;padding:10px;border-radius:10px;background:#fff2e8;border:1px solid #efc7aa"><b>Better accuracy:</b> Install <b>Wispr Flow</b> (com.wispr.flowapp) from Play Store, then use <b>Wake Wispr</b> to dictate in any language. MyMemory handles translation.</div>';
    showVoiceCard('What I can do (voice) + Whisper Flow', `
      <ul style="margin:0;padding-left:18px;line-height:1.7">
        <li><b>Billing:</b> “Bill two Tata Salt and half kilo Toor Dal, UPI” (or cash). Confirm on card.</li>
        <li><b>Damage:</b> “Mark three Amul Milk packets damaged today”. Confirm on card.</li>
        <li><b>Alerts:</b> “Read alerts”. <b>Navigate:</b> “Show stock/sales/orders/voice”.</li>
        <li><b>Commands:</b> “List commands” reads the saved command catalog. Irrelevant requests are answered politely and redirected to shop work.</li>
        <li><b>Languages:</b> Set <b>Store Owner / Voice</b> (Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu, Odia, Assamese, English). Use the always-visible <b>English / हिन्दी / தமிழ்</b> keyboard in the footer, or dictate with <b>Wake Wispr</b>; MyMemory translates multilingual input to English, on-device Gemini Nano improves intent/item parsing when available, and replies are spoken back in the language the customer used.</li>
      </ul>
      ${wisprNote}
      <div class="muted" style="margin-top:8px">Hands-free starts on load. Say <b>“Hey Kirana”</b> then a command, or just speak; say <b>“confirm”</b>, <b>“pay”</b>, or <b>“cancel”</b> to finish the card. Useful commands are stored locally in the command DB.</div>
    `, (hasWispr ? '' : '<button class="btn primary" id="vcOpenWispr">Open Wispr Flow (Play Store)</button> ') + '<button class="btn secondary" id="vcClose">Done</button>');
    document.getElementById('vcOpenWispr')?.addEventListener('click', () => {
      if (window.AndroidBridge && window.AndroidBridge.openWisprFlow) window.AndroidBridge.openWisprFlow();
    });
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
    assistantSay('help', msg);
  }

  function showCommandCard() {
    const msg = commandListText();
    const rows = commandDb.map(c => {
      const examples = (c.examples || []).slice(0, 2).map(e => '“' + escapeHtml(e) + '”').join(' / ');
      const keys = (c.keywords || []).slice(0, 8).map(k => escapeHtml(k)).join(', ');
      return '<li><b>' + escapeHtml(c.label || c.id) + '</b>: ' + examples + (keys ? '<div class="muted">Also: ' + keys + '</div>' : '') + '</li>';
    }).join('');
    showVoiceCard('Shop commands (saved DB)', '<ol style="margin:0;padding-left:18px;line-height:1.7">' + rows + '</ol><div class="muted" style="margin-top:8px">Ask for a command by name, or say “help”. Hands-free confirmation: say “confirm”, “pay”, or “cancel”.</div>', '<button class="btn secondary" id="vcClose">Done</button>');
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
    assistantSay('commands', msg);
  }

  async function speakWarningsVoice() {
    const warns = getWarnings();
    const lang = voiceReplyLang();
    const from = (els.ownerLang && els.ownerLang.value) || 'en-IN';
    const msg = warns.length
      ? warns.slice(0, 3).map(w => w.text).join('. ')
      : 'No urgent warnings.';
    const spoken = await localizedText(msg, from, lang);
    speakText(spoken, lang);
    showVoiceCard('Voice summary', escapeHtml(msg), '<button class="btn secondary" id="vcClose">Close</button>');
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
  }

  function getWarnings() {
    const warns = [];
    const today = new Date();
    const lang = (els.ownerLang && els.ownerLang.value) || 'en-IN';
    state.stock.forEach(it => {
      const exp = new Date(it.expiry);
      const days = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
      if (days <= 3) {
        let t = `${it.name} expires in ${days} day(s).`;
        if (lang.startsWith('hi')) t = `${it.name} ${days} दिन में expire होगा।`;
        else if (lang.startsWith('ta')) t = `${it.name} ${days} நாளில் காலாவதியாகும்.`;
        warns.push({ type: 'bad', text: t });
      } else if (it.qty <= it.reorderLevel) {
        let t = `${it.name} low stock (${it.qty} left). Reorder soon.`;
        if (lang.startsWith('hi')) t = `${it.name} कम स्टॉक (${it.qty} बचा)। जल्दी ऑर्डर करें।`;
        else if (lang.startsWith('ta')) t = `${it.name} குறைந்த இருப்பு (${it.qty} மீதி). விரைவில் ஆர்டர் செய்யவும்.`;
        warns.push({ type: 'warn', text: t });
      }
    });
    return warns;
  }

  let handsfreeMode = true;
  let handsfreeRestartTimer = null;
  try { handsfreeMode = localStorage.getItem(HANDSFREE_KEY) !== 'off'; } catch(e){}

  function setNativeContinuous(on) {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setContinuousListening === 'function') {
        window.AndroidBridge.setContinuousListening(!!on);
      }
    } catch (e) {}
  }

  function stopHandsfreeRestart() {
    if (handsfreeRestartTimer) clearTimeout(handsfreeRestartTimer);
    handsfreeRestartTimer = null;
  }

  function stopNativeListening() {
    stopHandsfreeRestart();
    setNativeContinuous(false);
    try { stopActiveRecognition(); } catch(e){}
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.stopListening === 'function') {
        window.AndroidBridge.stopListening();
      }
    } catch (e) {}
    setMicState('idle');
  }

  function scheduleHandsfreeRestart(delay) {
    if (!handsfreeMode || wisprListening) return;
    const hasNativeMic = !!(window.AndroidBridge && typeof window.AndroidBridge.startListening === 'function');
    if (!hasNativeMic && !webMicEnabledByUser) {
      setMicState('idle');
      return;
    }
    stopHandsfreeRestart();
    handsfreeRestartTimer = setTimeout(() => {
      handsfreeRestartTimer = null;
      if (!handsfreeMode || speaking || wisprListening) return;
      try { startNativeListening(); } catch(e){}
    }, delay);
  }

  function startHandsfreeListening() {
    if (!handsfreeMode) return;
    stopHandsfreeRestart();
    if (speaking) { scheduleHandsfreeRestart(600); return; }
    if (els.micBtn && typeof els.micBtn.classList.contains === 'function' && els.micBtn.classList.contains('listening')) return;
    startNativeListening(false);
  }

  function setWisprListening(on, restartAfter) {
    wisprListening = !!on;
    if (wisprTimer) { clearTimeout(wisprTimer); wisprTimer = null; }
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setWisprActive === 'function') {
        window.AndroidBridge.setWisprActive(wisprListening);
      }
    } catch (e) {}
    if (wisprListening) {
      stopHandsfreeRestart();
      wisprTimer = setTimeout(() => setWisprListening(false, false), 30000);
    } else if (restartAfter !== false && handsfreeMode) {
      scheduleHandsfreeRestart(600);
    }
  }

  function showAiAnswerCard(display, answer, sourceLang) {
    const body = '<div class="muted">' + escapeHtml(display || '').replace(/\n/g, '<br>') + '</div>'
      + '<div style="margin-top:10px;font-size:1.05rem">' + escapeHtml(answer) + '</div>'
      + '<div class="muted" style="margin-top:8px">AI answer · spoken in ' + escapeHtml(langName(sourceLang)) + '.</div>';
    showVoiceCard('AI answer', body, '<button class="btn secondary small" id="vcAiClose">Done</button> <button class="btn ghost small" id="vcAiHelp">Shop commands</button>');
    document.getElementById('vcAiClose')?.addEventListener('click', () => clearVoiceCard());
    document.getElementById('vcAiHelp')?.addEventListener('click', () => showHelpCard());
  }

  async function processHeardText(text) {
    if (!text || !text.trim()) return;
    const raw = text.trim();
    if (wisprListening) setWisprListening(false, false);
    const wakePrefix = /^(?:(?:hey|ok|okay|namaste|vanakkam|नमस्ते|वणक्कम|வணக்கம்)\s+)?(?:kirana|wosov|किराना|वोसोव|கிரானா|வோசோவ்)(?:[\s,:-]+|$)/i;
    if (wakePrefix.test(raw)) {
      const stripped = raw.replace(wakePrefix, '').trim();
      if (stripped && stripped !== raw) { await processHeardText(stripped); return; }
      try { assistantSay('listening'); } catch(e){}
      showVoiceCard('Hey Kirana — listening', 'Say your command now (e.g. “Bill two Tata Salt, UPI”). The mic stays on continuously.', '');
      return;
    }
    if (handlePendingVoiceResponse(raw)) {
      if (els.heardText) els.heardText.textContent = raw + '\n→ voice confirmation';
      return;
    }
    const sourceLang = detectLanguage(raw) || ((els.customerLang && els.customerLang.value) || 'en-IN');
    rememberVoiceLanguage(sourceLang);
    pendingCustomerReply = '';
    let command = raw;
    let display = raw;
    if (myMemoryCode(sourceLang) !== 'en') {
      const tr = await translateText(raw, sourceLang, 'en-IN');
      if (tr && tr.trim()) {
        command = tr.trim();
        display = raw + '\n→ ' + command + '  (MyMemory: ' + langName(sourceLang) + ' → English)';
      }
    }
    const ai = await askOnDeviceLlm(command, sourceLang);
    if (ai) {
      const intent = String(ai.intent || '').toLowerCase();
      const ownerText = String(ai.ownerText || '').trim();
      const customerReply = String(ai.customerReply || '').trim();
      if (intent === 'chat' || intent === 'unknown') {
        const answer = ownerText || customerReply || command;
        const spoken = customerReply || await localizedText(answer, 'en-IN', sourceLang);
        if (els.heardText) els.heardText.textContent = display;
        showAiAnswerCard(display, answer, sourceLang);
        speakText(spoken, sourceLang);
        return;
      }
      command = buildCanonicalCommand(ai, command);
      pendingCustomerReply = customerReply.slice(0, 240);
      display = display + '\n→ ' + (ownerText || command) + '  (On-device AI: ' + langName(sourceLang) + ' → English)';
    } else if (!looksLikeShopCommand(command)) {
      const local = offlineChatAnswer(command, sourceLang);
      const answer = local.answer;
      const spoken = await localizedText(local.reply || answer, 'en-IN', sourceLang);
      if (els.heardText) els.heardText.textContent = display;
      showAiAnswerCard(display, answer, sourceLang);
      speakText(spoken, sourceLang);
      return;
    }
    if (els.heardText) els.heardText.textContent = display;
    handleVoiceCommand(command, display);
  }
  window.processHeardText = processHeardText;
  window.wosovCommandDb = () => JSON.parse(JSON.stringify(commandDb));
  window.wosovSaveCommandDb = (commands) => saveCommandDb(commands);

  // Android native STT bridge callbacks
  window.onAndroidSpeechResult = function (text) {
    if (speaking) return;
    setMicState('idle');
    if (!text) {
      if (handsfreeMode) {
        scheduleHandsfreeRestart(600);
        return;
      }
      showVoiceCard('No speech', 'Did not catch that. Try again.', '<button class="btn secondary small" id="vcClose">Close</button>');
      document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
      return;
    }
    els.heardText.textContent = text;
    processHeardText(text);
    if (handsfreeMode) {
      scheduleHandsfreeRestart(REPLY_WATCH_MS);
    }
  };
  window.onAndroidSpeechError = function (err) {
    setMicState('idle');
    if (handsfreeMode) {
      scheduleHandsfreeRestart(1200);
      return;
    }
    showVoiceCard('Mic error', 'Could not capture audio. Check microphone permission.', '<button class="btn secondary small" id="vcClose">Close</button>');
    document.getElementById('vcClose')?.addEventListener('click', () => clearVoiceCard());
  };

  async function startNativeListening(force) {
    if (speaking) return;
    const lang = voiceReplyLang();
    setNativeContinuous(handsfreeMode);
    if (window.AndroidBridge && typeof window.AndroidBridge.startListening === 'function') {
      setMicState('listening');
      try {
        if (force && typeof window.AndroidBridge.startMicNow === 'function') window.AndroidBridge.startMicNow(lang);
        else window.AndroidBridge.startListening(lang);
      } catch (e) {
        setMicState('idle');
      }
    } else if (typeof recognizer !== 'undefined' && recognizer) {
      if (webMicActive || webMicStarting) return;
      webMicStarting = true;
      setMicState('starting');
      if (!(await ensureWebMicPermission())) {
        webMicStarting = false;
        return;
      }
      if (!webMicStarting || speaking || webMicActive) {
        webMicStarting = false;
        return;
      }
      try {
        webMicFailureReported = false;
        recognizer.lang = lang;
        recognizer.start();
        webMicStartTimer = setTimeout(() => {
          if (!webMicStarting) return;
          webMicStarting = false;
          webMicFailureReported = true;
          try { recognizer.abort(); } catch (e) {}
          showWebMicError('speech-start-timeout');
        }, WEBMIC_START_TIMEOUT_MS);
      } catch (e) {
        webMicStarting = false;
        showWebMicError(e && (e.name || e.message) || e);
      }
    } else {
      showWebMicError('unsupported');
    }
  }
  window.wosovStartMic = function(){ try{ onMicTap(); }catch(e){ alert('mic err '+e); } };
  window.wosovToggleHandsfree = function(){ try{ toggleHandsfree(); }catch(e){ alert('hf err '+e); } };
  window.wosovOpenWispr = function(){ try{ if (typeof openWisprTap === 'function') openWisprTap(); else alert('Not ready yet'); }catch(e){ alert('wispr err '+e); } };

  function wakeWispr() {
    try {
      setWisprListening(true);
      const lang = voiceReplyLang();
      const prompt = 'Dictate in ' + langName(lang) + ' for WOSOV. Then share back to WOSOV.';
      const target = els.footerWisprBox || els.wisprBox;
      if (target) {
        target.focus();
        if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (window.AndroidBridge && typeof window.AndroidBridge.wakeWisprFlow === 'function') {
        window.AndroidBridge.wakeWisprFlow(lang, prompt);
        return;
      }
      if (window.AndroidBridge && typeof window.AndroidBridge.openWisprFlow === 'function') {
        window.AndroidBridge.openWisprFlow();
      }
      alert('Wispr opened. Dictate in ' + langName(lang) + ', paste/type in the small box by the mic, then tap Use — MyMemory will translate it.');
    } catch (e) {
      alert('Wispr wake: ' + e);
    }
  }
  window.wosovWakeWispr = wakeWispr;

  function useFooterText() {
    try {
      const input = els.footerWisprBox;
      const text = (input && input.value || '').trim();
      if (!text) { alert('Dictate with Wispr or type first.'); return; }
      if (input) input.value = '';
      setWisprListening(false, false);
      processHeardText(text);
    } catch (e) {
      alert('Use text: ' + e);
    }
  }
  window.wosovUseFooterText = useFooterText;

  function setKeyboardLang(tag) {
    if (!KEYBOARD_LANGS.includes(tag)) return;
    rememberVoiceLanguage(tag);
    if (els.customerLang && Array.from(els.customerLang.options || []).some(o => o.value === tag)) {
      els.customerLang.value = tag;
    }
    const placeholders = {
      'en-IN': 'Type English command…',
      'hi-IN': 'हिंदी में लिखें…',
      'ta-IN': 'தமிழில் உள்ளிடவும்…'
    };
    if (els.keyboardBox) {
      els.keyboardBox.lang = tag;
      els.keyboardBox.placeholder = placeholders[tag] || 'Type here…';
    }
    els.kbChips.forEach(chip => chip.classList.toggle('active', chip.dataset.lang === tag));
    try { updateTranslationLabels(); } catch(e){}
  }

  function useKeyboardText() {
    try {
      const input = els.keyboardBox;
      const text = (input && input.value || '').trim();
      if (!text) { alert('Type in the keyboard box first.'); return; }
      if (input) input.value = '';
      setWisprListening(false, false);
      processHeardText(text);
    } catch (e) {
      alert('Keyboard: ' + e);
    }
  }
  window.wosovUseKeyboardText = useKeyboardText;
  window.wosovSetKeyboardLang = setKeyboardLang;

  els.kbChips.forEach(chip => chip.addEventListener('click', () => setKeyboardLang(chip.dataset.lang)));
  if (els.btnUseKeyboard) els.btnUseKeyboard.addEventListener('click', useKeyboardText);
  if (els.keyboardBox) {
    els.keyboardBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); useKeyboardText(); }
    });
  }

  // Mic click
  function onMicTap() {
    if (speaking) return;
    const hasNativeMic = !!(window.AndroidBridge && typeof window.AndroidBridge.startListening === 'function');
    if (!hasNativeMic) webMicEnabledByUser = true;
    if (handsfreeMode) { startNativeListening(false); return; }
    if (els.micBtn && typeof els.micBtn.classList.contains === 'function' && els.micBtn.classList.contains('listening')) stopNativeListening();
    else startNativeListening(true);
  }
  els.micBtn.addEventListener('click', onMicTap);
  els.micBtn.addEventListener('touchend', (e) => { e.preventDefault(); onMicTap(); }, { passive: false });

  if (recognizer) {
    recognizer.onstart = () => {
      if (webMicStartTimer) clearTimeout(webMicStartTimer);
      webMicStartTimer = null;
      webMicStarting = false;
      webMicActive = true;
      setMicState('listening');
    };
    recognizer.onresult = (ev) => {
      if (speaking) return;
      const text = ev.results[0][0].transcript;
      const conf = ev.results[0][0].confidence || 1;
      if (conf < 0.25) {
        assistantSay('speak_up');
        if (handsfreeMode) scheduleHandsfreeRestart(REPLY_WATCH_MS);
        return;
      }
      processHeardText(text);
      if (handsfreeMode) scheduleHandsfreeRestart(REPLY_WATCH_MS);
    };
    recognizer.onerror = (ev) => {
      if (webMicStartTimer) clearTimeout(webMicStartTimer);
      webMicStartTimer = null;
      webMicStarting = false;
      webMicActive = false;
      if (speaking) return;
      const code = String((ev && ev.error) || 'unknown');
      if (code === 'no-speech' || code === 'aborted') {
        setMicState('idle');
        return;
      }
      webMicFailureReported = true;
      stopHandsfreeRestart();
      showWebMicError(code);
    };
    recognizer.onend = () => {
      if (webMicStartTimer) clearTimeout(webMicStartTimer);
      webMicStartTimer = null;
      webMicStarting = false;
      webMicActive = false;
      if (speaking) return;
      if (webMicFailureReported) {
        webMicFailureReported = false;
        return;
      }
      if (handsfreeMode) scheduleHandsfreeRestart(REPLY_WATCH_MS);
      else if (els.micBtn.classList.contains('listening')) setMicState('idle');
    };
  }

  function updateTranslationLabels() {
    if (els.lblCustomerSays) els.lblCustomerSays.textContent = 'Customer says (' + langName(els.customerLang && els.customerLang.value) + ')';
    if (els.lblOwnerView) els.lblOwnerView.textContent = 'Shown to owner (' + langName(els.ownerLang && els.ownerLang.value) + ')';
    if (els.lblOwnerReply) els.lblOwnerReply.textContent = 'Owner reply (' + langName(els.ownerLang && els.ownerLang.value) + ')';
    if (els.lblCustomerReceives) els.lblCustomerReceives.textContent = 'Sent to customer (' + langName(els.customerLang && els.customerLang.value) + ')';
  }

  async function doTranslateLive() {
    if (!els.btnTranslateDemo) return;
    els.btnTranslateDemo.disabled = true;
    if (els.translationStatus) els.translationStatus.textContent = 'Translating with MyMemory…';
    try {
      const customerText = (els.custHindi && els.custHindi.value || '').trim();
      const ownerReply = (els.ownerTamilReply && els.ownerTamilReply.value || '').trim();
      const fromCustomer = els.customerLang && els.customerLang.value;
      const fromOwner = els.ownerLang && els.ownerLang.value;
      const [toOwner, toCustomer] = await Promise.all([
        translateText(customerText, fromCustomer, fromOwner),
        translateText(ownerReply, fromOwner, fromCustomer)
      ]);
      if (els.custToTamil) els.custToTamil.textContent = toOwner;
      if (els.ownerToHindi) els.ownerToHindi.textContent = toCustomer;
      if (els.translationStatus) {
        els.translationStatus.textContent = translatorOnline === false
          ? 'MyMemory offline — demo phrase fallback used.'
          : 'Translated with MyMemory.';
      }
    } catch (e) {
      if (els.translationStatus) els.translationStatus.textContent = 'Translation failed: ' + e;
    } finally {
      els.btnTranslateDemo.disabled = false;
    }
  }
  window.wosovTranslateDemo = doTranslateLive;
  if (els.btnTranslateDemo) {
    els.btnTranslateDemo.addEventListener('click', doTranslateLive);
    els.btnTranslateDemo.addEventListener('touchend', (e) => { e.preventDefault(); doTranslateLive(); }, { passive: false });
  }

  setOnDeviceStatus('On-device AI: checking…');

  function speakToCustomer() {
    const text = (els.ownerToHindi && els.ownerToHindi.textContent || '').trim();
    if (!text || text === '—') { alert('Translate the reply first.'); return; }
    speakText(text, voiceReplyLang());
  }
  if (els.speakCustomerBtn) {
    els.speakCustomerBtn.addEventListener('click', speakToCustomer);
    els.speakCustomerBtn.addEventListener('touchend', (e) => { e.preventDefault(); speakToCustomer(); }, { passive: false });
  }
  function doSaveCustOrder() {
    try {
      const rec = {
        id: 'co_' + Date.now(),
        customerLang: (els.customerLang && els.customerLang.value) || 'hi-IN',
        ownerLang: (els.ownerLang && els.ownerLang.value) || 'en-IN',
        customerText: (els.custHindi && els.custHindi.value || '').trim(),
        shownOwner: (els.custToTamil && els.custToTamil.textContent) || '',
        replyOwner: (els.ownerTamilReply && els.ownerTamilReply.value || '').trim(),
        replyCustomer: (els.ownerToHindi && els.ownerToHindi.textContent) || '',
        at: new Date().toLocaleString('en-IN')
      };
      state.customerOrders.unshift(rec);
      addAction('Customer order saved');
      saveState('Customer order saved');
      if (typeof assistantSay === 'function') assistantSay('order_saved');
    } catch (e) { alert('Save err: ' + e); }
  }
  window.wosovSaveCustOrder = doSaveCustOrder;
  if (els.btnSaveCustOrder) {
    els.btnSaveCustOrder.addEventListener('click', doSaveCustOrder);
    els.btnSaveCustOrder.addEventListener('touchend', (e) => { e.preventDefault(); doSaveCustOrder(); }, { passive: false });
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function renderAll() {
    // metrics
    const salesTodayTotal = state.salesToday.reduce((a,s) => a + s.total, 0);
    els.metricSales.textContent = formatINR(salesTodayTotal.toFixed(0));
    els.metricTxn.textContent = state.salesToday.length + ' transactions';
    els.metricCash.textContent = formatINR(state.cashToday.toFixed(0));
    els.metricUpi.textContent = formatINR(state.upiToday.toFixed(0));
    els.metricCredit.textContent = formatINR(state.creditToday.toFixed(0));
    const stockValue = state.stock.reduce((a,it) => a + (it.qty * it.price), 0);
    els.metricStockValue.textContent = formatINR(stockValue.toFixed(0));
    const lowCount = state.stock.filter(it => it.qty <= it.reorderLevel).length;
    els.metricLowStock.textContent = lowCount + ' low stock';
    const shrinkTotal = state.shrinkage.reduce((a,s) => a + (s.loss || 0), 0);
    els.metricShrinkage.textContent = formatINR(shrinkTotal.toFixed(0));
    els.metricOrders.textContent = (state.customerOrders.length + state.supplierOrders.length);

    // alerts
    const warns = getWarnings();
    els.alertsRow.innerHTML = '';
    if (warns.length === 0) {
      els.alertsRow.innerHTML = '<div class="alert ok"><strong>All good</strong><div class="muted">No urgent reorder or expiry warnings.</div></div>';
    } else {
      warns.slice(0, 4).forEach(w => {
        const div = document.createElement('div');
        div.className = 'alert ' + (w.type === 'bad' ? 'bad' : 'warn');
        div.innerHTML = `<strong>${w.type === 'bad' ? 'Expiry alert' : 'Low stock'}</strong><div>${escapeHtml(w.text)}</div>`;
        els.alertsRow.appendChild(div);
      });
    }

    // recent actions
    els.recentActions.innerHTML = '';
    (state.actions.length ? state.actions : [{ text: 'No recent actions yet.', at: '' }]).forEach(a => {
      const li = document.createElement('li');
      li.innerHTML = `<div>${escapeHtml(a.text)}</div>${a.at ? `<div class="time">${a.at}</div>` : ''}`;
      els.recentActions.appendChild(li);
    });

    // stock grid
    els.stockGrid.innerHTML = '';
    state.stock.forEach(it => {
      const exp = new Date(it.expiry);
      const days = Math.ceil((exp - new Date()) / (1000 * 60 * 60 * 24));
      const low = it.qty <= it.reorderLevel;
      const card = document.createElement('div');
      card.className = 'card stock-card';
      card.innerHTML = `
        <h4>${escapeHtml(it.name)}</h4>
        <div class="pill-row">${it.synonyms.slice(0,3).map(s => `<span class="pill">${escapeHtml(s)}</span>`).join('')}</div>
        <div class="stock-meta">
          <div>Qty: <strong class="${low ? 'low' : ''}">${it.qty} ${it.unitType}</strong></div>
          <div>Price: <strong>${formatINR(it.price)}</strong></div>
          <div>Reorder at: ${it.reorderLevel} ${it.unitType}</div>
          <div>Expiry: ${it.expiry} ${days <= 3 ? '<span class="low">(soon)</span>' : ''}</div>
        </div>
      `;
      els.stockGrid.appendChild(card);
    });

    // suppliers
    els.supplierList.innerHTML = '';
    state.suppliers.forEach(su => {
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML = `<strong>${escapeHtml(su.name)}</strong><div class="muted">${escapeHtml(su.phone)}</div><div style="margin-top:6px">Sells: ${su.items.map(escapeHtml).join(', ')}</div>`;
      els.supplierList.appendChild(div);
    });

    // purchase orders suggestion
    els.poList.innerHTML = '';
    const rice = state.stock.find(s => s.id === 's7');
    if (rice && rice.qty <= rice.reorderLevel + 20) {
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML = `<strong>Suggested: 25kg Ponni Rice</strong><div class="muted">From Sri Lakshmi Traders</div>
        <div class="row-actions"><button class="btn primary small" id="sendPO">Send</button></div>`;
      els.poList.appendChild(div);
      const sendBtn = document.getElementById('sendPO');
      if (sendBtn) {
        sendBtn.addEventListener('click', () => {
          state.supplierOrders.unshift({ text: 'PO: 25kg Ponni Rice to Sri Lakshmi Traders', at: new Date().toLocaleString('en-IN') });
          addAction('Supplier PO sent (25kg Ponni Rice)');
          saveState('PO sent');
          speakLocalized('Purchase order sent to Sri Lakshmi Traders.', 'en-IN', voiceReplyLang());
        });
      }
    } else {
      els.poList.innerHTML = '<div class="muted">No urgent purchase orders.</div>';
    }

    // sales list
    els.salesList.innerHTML = '';
    (state.salesToday.length ? state.salesToday : [{ at: '', items: [], total: 0, mode: '—' }]).slice(0, 10).forEach(s => {
      if (!s.at && s.total === 0) {
        els.salesList.innerHTML = '<li class="muted">No sales yet today.</li>';
        return;
      }
      const li = document.createElement('li');
      li.innerHTML = `<div><strong>${formatINR(s.total)}</strong> via ${escapeHtml(s.mode)}</div><div class="muted">${(s.items||[]).map(i => `${escapeHtml(i.name)} x${i.qty}`).join(', ')}</div><div class="time">${escapeHtml(s.at)}</div>`;
      els.salesList.appendChild(li);
    });

    // shrink list
    els.shrinkList.innerHTML = '';
    if (state.shrinkage.length === 0) {
      els.shrinkList.innerHTML = '<li class="muted">No shrinkage recorded.</li>';
    } else {
      state.shrinkage.slice(0, 10).forEach(s => {
        const li = document.createElement('li');
        li.innerHTML = `<div><strong>${escapeHtml(s.item)}</strong> — ${s.qty} pcs (${formatINR(s.loss)})</div><div class="muted">${s.flagged ? 'Flagged for supplier claim' : 'No claim flag'}</div><div class="time">${escapeHtml(s.at)}</div>`;
        els.shrinkList.appendChild(li);
      });
    }

    els.lastSync.textContent = 'Last sync: ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    updateNetwork();
  }

  // init
  try { state = loadState(); if(!state||!state.stock||!state.stock.length) state = cloneDefault(); } catch(e){ state = cloneDefault(); }
  renderAll();
  setMicState('idle');
  try { updateTranslationLabels(); } catch(e){}
  try { setKeyboardLang(KEYBOARD_LANGS.includes(customerVoiceLang) ? customerVoiceLang : 'en-IN'); } catch(e){}
  if (els.ownerLang) els.ownerLang.addEventListener('change', updateTranslationLabels);
  if (els.customerLang) els.customerLang.addEventListener('change', () => {
    const tag = els.customerLang.value;
    if (KEYBOARD_LANGS.includes(tag)) setKeyboardLang(tag);
    else {
      rememberVoiceLanguage(tag);
      els.kbChips.forEach(chip => chip.classList.remove('active'));
      updateTranslationLabels();
    }
  });
  try { if(els.btnTranslateDemo) els.btnTranslateDemo.click(); } catch(e){}
  const hfBtn = document.getElementById('handsfreeBtn');
  function setHandsfreeUI(on, userInitiated) {
    handsfreeMode = !!on;
    try { localStorage.setItem(HANDSFREE_KEY, handsfreeMode ? 'on' : 'off'); } catch(e){}
    if (hfBtn) {
      hfBtn.textContent = handsfreeMode ? 'Hands-free: On' : 'Hands-free: Off';
      hfBtn.classList.toggle('primary', handsfreeMode);
      hfBtn.classList.toggle('secondary', !handsfreeMode);
    }
    setNativeContinuous(handsfreeMode);
    if (handsfreeMode) {
      const hasNativeMic = !!(window.AndroidBridge && typeof window.AndroidBridge.startListening === 'function');
      if (hasNativeMic) startHandsfreeListening();
      else if (userInitiated) {
        webMicEnabledByUser = true;
        startHandsfreeListening();
      } else {
        stopHandsfreeRestart();
        setMicState('idle');
      }
    } else {
      webMicEnabledByUser = false;
      stopNativeListening();
    }
  }
  function toggleHandsfree() {
    try {
      const next = !handsfreeMode;
      setHandsfreeUI(next, true);
      if (typeof speakLocalized === 'function') {
        speakLocalized(next ? 'Hands free mode on. I will keep listening.' : 'Hands free mode off. Tap the mic to speak.', 'en-IN', voiceReplyLang());
      }
    } catch(e) { alert('Handsfree: '+e); }
  }
  window.wosovToggleHandsfree = toggleHandsfree;
  if (hfBtn) {
    hfBtn.addEventListener('click', toggleHandsfree);
    hfBtn.addEventListener('touchend', (e) => { e.preventDefault(); toggleHandsfree(); }, { passive: false });
  }
  setHandsfreeUI(handsfreeMode);
  const openWispr = document.getElementById('btnOpenWispr');
  function openWisprTap() {
    try {
      if (typeof wakeWispr === 'function') wakeWispr();
      else if (window.AndroidBridge && window.AndroidBridge.openWisprFlow) window.AndroidBridge.openWisprFlow();
      else window.open('https://play.google.com/store/apps/details?id=com.wispr.flowapp', '_blank');
    } catch(e){ alert('Wispr: '+e); }
  }
  if (openWispr) {
    openWispr.addEventListener('click', openWisprTap);
    openWispr.addEventListener('touchend', (e) => { e.preventDefault(); openWisprTap(); }, { passive: false });
  }
  if (els.footerWisprBox) {
    els.footerWisprBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); useFooterText(); }
    });
  }
  // Auto-speak risk summary (Whisper-flow demo: proactive voice)
  setTimeout(() => {
    try {
      const warns = getWarnings();
      const from = (els.ownerLang && els.ownerLang.value) || 'en-IN';
      if (warns.length > 0) {
        const msg = 'Alerts. ' + warns.slice(0, 3).map(w => w.text).join('. ');
        speakLocalized(msg, from, voiceReplyLang());
      } else {
        speakLocalized('WOSOV ready. Hands-free is on. Say Hey Kirana, list commands, or help.', from, voiceReplyLang());
      }
    } catch (e) {}
  }, 1400);
})();