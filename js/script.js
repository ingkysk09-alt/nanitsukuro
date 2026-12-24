/* =========================================================
   なにつくろ 画面の動き
   ステップ0：土台（画面の切り替え・下のタブ・案内の帯・確認ダイアログ・保存の仕組み）
   ========================================================= */
'use strict';

// 拡大しない：iPhone の Safari は画面の設定だけでは2本指の拡大を止めないので、拡大の操作を受け付けない
['gesturestart', 'gesturechange'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));

// id から要素を取り出す近道
const $ = (id) => document.getElementById(id);

/* ---------------------------------------------------------
   保存の仕組み
   保存場所：このブラウザの中（localStorage）。キーの頭に「nanitsukuro-」を付ける。
   消える条件：ブラウザの履歴・サイトデータを消したとき。別のブラウザや端末では見えない。
   プライベートブラウズなどで保存できないときは、開いている間だけ覚えておく（画面は壊さない）。
   --------------------------------------------------------- */
const KEY_PREFIX = 'nanitsukuro-';
const memoryStore = {}; // 保存できないときの代わり（閉じると消える）
let storageOk = true;
try {
  localStorage.setItem(KEY_PREFIX + 'test', '1');
  localStorage.removeItem(KEY_PREFIX + 'test');
} catch (e) {
  storageOk = false;
}

const store = {
  // 読み出す。なければ（または壊れていたら）fallback を返す
  get(name, fallback) {
    let text = null;
    if (storageOk) {
      try { text = localStorage.getItem(KEY_PREFIX + name); } catch (e) { text = null; }
    } else {
      text = memoryStore[name] ?? null;
    }
    if (text === null) return fallback;
    try { return JSON.parse(text); } catch (e) { return fallback; }
  },
  // 保存する。容量がいっぱいなどで失敗したら false を返す
  set(name, value) {
    const text = JSON.stringify(value);
    if (!storageOk) { memoryStore[name] = text; return true; }
    try {
      localStorage.setItem(KEY_PREFIX + name, text);
      return true;
    } catch (e) {
      showToast('保存できませんでした。端末の空き容量を確かめてください');
      return false;
    }
  },
  remove(name) {
    delete memoryStore[name];
    if (storageOk) { try { localStorage.removeItem(KEY_PREFIX + name); } catch (e) { /* 何もしない */ } }
  },
};

/* ---------------------------------------------------------
   画面の切り替え
   --------------------------------------------------------- */
// 画面ごとに「下のタブのどれを光らせるか」。null は「開いた元のタブのまま」
const TAB_OF = {
  home: 'home', results: 'home',
  today: 'today', history: 'today',
  book: 'book', settings: 'settings',
  detail: null, register: null,
};
// 下のタブを出さない画面
const NO_TAB_SCREENS = ['register'];

// 画面を開いたときに中身を描く関数（画面名 → 関数）。各画面のところで登録する
const RENDERERS = {};

const view = {
  current: 'home', // いま表示している画面
  tab: 'home',     // いま光っているタブ
  history: [],     // 戻るボタン用に、来た順の画面を覚える
};

// 画面を表示する。back: true のときは戻る操作（履歴に積まない）
function go(name, options = {}) {
  const screen = $('s-' + name);
  if (!screen) return; // 存在しない画面名なら何もしない

  if (!options.back && name !== view.current) view.history.push(view.current);
  view.current = name;

  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s === screen));
  screen.scrollTop = 0;

  // 下のタブ：その画面のタブを光らせる（詳細・登録は開いた元のタブのまま）
  if (TAB_OF[name]) view.tab = TAB_OF[name];
  document.querySelectorAll('.tab').forEach((t) => {
    if (t.dataset.tab === view.tab) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  $('app').classList.toggle('hide-tabs', NO_TAB_SCREENS.includes(name));

  // 画面が変わったら、メニュー・案内は閉じ、固定ボタンは空にする（各画面が必要なら入れ直す）
  closeMenu();
  hideToast();
  setDock('');
  if (RENDERERS[name]) RENDERERS[name]();

  // 読み上げソフトに画面が変わったことを伝えるため、見出しへ移動する
  const heading = screen.querySelector('h1');
  if (heading && options.focus !== false) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

// 1つ前の画面へ戻る（履歴がなければ、いま光っているタブの画面へ）
function goBack() {
  const prev = view.history.pop();
  go(prev || view.tab, { back: true });
}

// 画面下の固定ボタンを入れ替える（html が空なら消す）
function setDock(html, note) {
  $('dock-action').innerHTML = html;
  const noteEl = $('dock-note');
  noteEl.textContent = note || '';
  noteEl.hidden = !note;
}

/* ---------------------------------------------------------
   お知らせの帯（トースト）
   例：showToast('保存しました')
       showToast('今日の献立に入れました（2品）', { actions: [{ label: 'もう1品探す', onClick: … }] })
   --------------------------------------------------------- */
let toastTimer = null;
function showToast(message, options = {}) {
  const toast = $('toast');
  const actions = options.actions || [];
  toast.innerHTML = '';

  const p = document.createElement('p');
  p.textContent = message; // 文字は textContent で入れる（画面の乗っ取りを防ぐ）
  toast.appendChild(p);

  if (actions.length) {
    const row = document.createElement('div');
    row.className = 'row';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = a.label;
      if (a.solid) b.className = 'solid';
      b.addEventListener('click', () => { hideToast(); if (a.onClick) a.onClick(); });
      row.appendChild(b);
    });
    toast.appendChild(row);
    $('dock').classList.add('hide-act'); // ボタン付きの案内の間は、下の大きいボタンを隠す
  }

  toast.classList.add('on');
  clearTimeout(toastTimer);
  // ボタン付きは8秒、文字だけは3秒で消える
  toastTimer = setTimeout(hideToast, options.ms || (actions.length ? 8000 : 3000));
}
// 案内にマウスやキーボードの位置が乗っている間は消さない。離れたら3秒後に消す
['mouseenter', 'focusin'].forEach((ev) => $('toast').addEventListener(ev, () => clearTimeout(toastTimer)));
['mouseleave', 'focusout'].forEach((ev) => $('toast').addEventListener(ev, () => {
  if (!$('toast').classList.contains('on')) return;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if ($('toast').matches(':hover') || $('toast').contains(document.activeElement)) return;
    hideToast();
  }, 3000);
}));
function hideToast() {
  clearTimeout(toastTimer);
  $('toast').classList.remove('on');
  $('dock').classList.remove('hide-act');
}

/* ---------------------------------------------------------
   確認ダイアログ
   例：const ok = await confirmDialog({ title: '削除しますか？', text: '元に戻せません', okLabel: '削除する', danger: true });
   --------------------------------------------------------- */
let dialogResolve = null;
let dialogReturnFocus = null;
function confirmDialog({ title, text = '', okLabel = 'OK', cancelLabel = 'やめる', danger = false }) {
  $('dlg-title').textContent = title;
  $('dlg-text').textContent = text;
  $('dlg-text').hidden = !text;
  const ok = $('dlg-ok');
  ok.textContent = okLabel;
  ok.classList.toggle('danger', danger);
  $('dlg-no').textContent = cancelLabel;

  dialogReturnFocus = document.activeElement; // 閉じたら元のボタンに戻す
  $('dialog-bg').hidden = false;
  $('dlg-no').focus(); // 間違えて押さないよう、最初は「やめる」に合わせる
  return new Promise((resolve) => { dialogResolve = resolve; });
}
function closeDialog(result) {
  $('dialog-bg').hidden = true;
  if (dialogReturnFocus && dialogReturnFocus.focus) dialogReturnFocus.focus();
  if (dialogResolve) { dialogResolve(result); dialogResolve = null; }
}
$('dlg-ok').addEventListener('click', () => closeDialog(true));
$('dlg-no').addEventListener('click', () => closeDialog(false));
// 後ろの暗いところを押したら「やめる」と同じ
$('dialog-bg').addEventListener('click', (e) => { if (e.target === $('dialog-bg')) closeDialog(false); });
// ダイアログの中だけでキーボードのフォーカスを回す。Esc で閉じる
$('dialog-bg').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeDialog(false); return; }
  if (e.key !== 'Tab') return;
  const first = $('dlg-no'), last = $('dlg-ok');
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* ---------------------------------------------------------
   レシピ詳細の「…」メニュー（中身の動きはステップ3・6）
   --------------------------------------------------------- */
function closeMenu() {
  $('detail-menu').classList.remove('on');
  $('detail-more').setAttribute('aria-expanded', 'false');
}
$('detail-more').addEventListener('click', () => {
  const open = !$('detail-menu').classList.contains('on');
  $('detail-menu').classList.toggle('on', open);
  $('detail-more').setAttribute('aria-expanded', String(open));
  if (open) ($('m-edit').hidden ? $('m-del') : $('m-edit')).focus();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !$('detail-menu').classList.contains('on')) return;
  closeMenu();
  $('detail-more').focus(); // 閉じたら「…」ボタンに戻す
});

/* =========================================================
   ステップ1：レシピのデータとレシピ帳
   ========================================================= */

/* ---------------------------------------------------------
   言葉の表記をそろえる（検索・別名の比べ方）
   全角・半角、カタカナ・ひらがな、大文字・小文字、空白の違いをなくして比べる
   --------------------------------------------------------- */
function normalizeWord(text) {
  return String(text || '')
    .normalize('NFKC')                                                    // 全角英数→半角、半角カナ→全角
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)) // カタカナ→ひらがな
    .toLowerCase()
    .replace(/[\s　]/g, '');                                              // 空白を取る
}

// 別名の辞書：そろえた言葉 → 食材ボタン・調味料の名前（例：「ぶたこま」→「豚肉」）
// 食材を足したときは buildWordIndex() で作り直す
let wordIndex = new Map();
function buildWordIndex() {
  wordIndex = new Map();
  const add = (word, name) => {
    const key = normalizeWord(word);
    if (key && !wordIndex.has(key)) wordIndex.set(key, name);
  };
  getAllIngredients().forEach((ing) => { add(ing.name, ing.name); (ing.words || []).forEach((w) => add(w, ing.name)); });
  SEASONINGS.forEach((s) => { add(s.name, s.name); s.words.forEach((w) => add(w, s.name)); });
}
buildWordIndex();
// 入力された言葉が、どの食材・調味料のことか（なければ null）
function resolveWord(text) {
  return wordIndex.get(normalizeWord(text)) || null;
}

/* ---------------------------------------------------------
   レシピの一覧
   同梱レシピ（recipes.js）＋自分のレシピ（ブラウザに保存。ステップ6で登録できるようになる）
   同梱レシピを編集・削除したときは、元の同梱レシピを「隠す」一覧に入れる
   --------------------------------------------------------- */
function getMyRecipes() {
  const list = store.get('myRecipes', []);
  return Array.isArray(list) ? list : []; // 壊れていても画面は止めない
}
function getHiddenIds() {
  const list = store.get('hiddenBundled', []);
  return Array.isArray(list) ? list : [];
}
function getAllRecipes() {
  const mine = getMyRecipes();
  // 隠した同梱レシピと、同じ id の「自分のレシピ」がある同梱レシピは出さない（2つ並ぶのを防ぐ）
  const skip = new Set(getHiddenIds().concat(mine.map((r) => r.id)));
  return BUNDLED_RECIPES.filter((r) => !skip.has(r.id)).concat(mine);
}

/* LINEのレシピ34件は、前は設定の「読み込む」で端末に入れていたが、今は同梱している。
   読み込んだまま直していないものは端末から外し、同梱のほうを使う（同梱を直したとき、その端末にも反映されるように）。
   自分で直したものは、そのまま残す。
   直したかどうかは、読み込み用ファイルの内容から計算した短い目印（指紋）と比べて判断する */
const LINE_IMPORT_FINGERPRINTS = {
  line01: '1e4hdz8', line02: 'fgcjx7', line03: '10yxffe', line04: '18oi0eu', line05: '1q0dhtx',
  line06: '1t5i2yd', line07: '1dv7tm', line08: 'c9l7cl', line09: '5jvyd5', line10: '12blim0',
  line11: 'puu6k4', line12: '18nfr85', line13: '9f1ijc', line14: '15cg4kr', line15: '1bnppla',
  line16: 'ezvo4j', line17: '13qe9c6', line18: 'zg8z4v', line19: '1iv18wl', line20: '6b5i8j',
  line21: '10i4jdc', line22: 'at7v0s', line23: '1xx3tjx', line24: 'ypcvs7', line25: 'h2ixr0',
  line26: 'exoit', line27: 'tv7h2f', line28: '7ne7q6', line29: '3442tb', line30: '1ch33xq',
  line31: 'dv6nl4', line32: 'hb1zdn', line33: '1xuqlfp', line34: '1l6nw5o',
};
function recipeFingerprint(r) {
  const text = JSON.stringify([r.name, r.kind, r.sys, r.ill, r.time, r.sv, r.main, r.buy, r.ings, r.steps, r.memo]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
function tidyImportedLineRecipes() {
  const mine = getMyRecipes();
  const same = new Set(mine.filter((r) => r && LINE_IMPORT_FINGERPRINTS[r.id] === recipeFingerprint(r)).map((r) => r.id));
  if (!same.size) return;
  // 先に「隠す」一覧から外す（途中で止まっても、レシピが消えて見えないように）
  store.set('hiddenBundled', getHiddenIds().filter((id) => !same.has(id)));
  store.set('myRecipes', mine.filter((r) => !same.has(r.id)));
}
function findRecipe(id) {
  const r = getAllRecipes().find((x) => x.id === id) || null;
  return r === SOUP_RECIPE ? currentSoup() : r; // 余り野菜スープは、選んだ味と野菜で組み立てる
}

/* ---------------------------------------------------------
   余り野菜スープ（内容は soup.js）
   保存の形：soup … { flavor: 味の id, vegs: [野菜], extras: [足すもの] }
   --------------------------------------------------------- */
// 入れられる野菜の一覧（順番の表にある野菜＋設定で足した野菜）
function soupVegNames() {
  const known = [].concat(SOUP_VEGS.root, SOUP_VEGS.mid, SOUP_VEGS.quick);
  return getAllIngredients().filter((x) => known.includes(x.name) || (x.cat === '野菜' && !INGREDIENTS.includes(x) && !INGREDIENTS.some((i) => i.name === x.name))).map((x) => x.name);
}
function getSoup() {
  const s = store.get('soup', null) || {};
  const names = soupVegNames();
  return {
    flavor: SOUP_FLAVORS.some((f) => f.id === s.flavor) ? s.flavor : SOUP_FLAVORS[0].id,
    vegs: Array.isArray(s.vegs) ? names.filter((n) => s.vegs.includes(n)) : [],
    extras: Array.isArray(s.extras) ? SOUP_EXTRAS.filter((n) => s.extras.includes(n)) : [],
  };
}
function currentSoup() {
  const s = getSoup();
  return buildSoup(s.flavor, s.vegs, s.extras);
}
function saveSoup(s) {
  store.set('soup', s);
  cook.steps[SOUP_ID] = 0; // 作り方が変わるので、調理モードは最初の手順から
  // 今日の献立に入れたあとで味を変えたら、献立の控えも合わせる
  const menu = getToday();
  const i = menu.items.findIndex((x) => x.id === SOUP_ID);
  if (i >= 0) { menu.items[i] = snapshotOf(currentSoup()); saveToday(menu); }
}
// 食材を選んでから開いたとき：選んだ野菜をそのまま入れる（献立に入れたあとは変えない）
function fillSoupFromPick() {
  const vegs = soupVegNames().filter((n) => pick.selected.has(n));
  if (vegs.length && !isInToday(SOUP_ID)) saveSoup(Object.assign(getSoup(), { vegs }));
}
// 詳細画面の「味を選ぶ」「入れる野菜」
function renderSoupPanel(show) {
  const box = $('detail-soup');
  const focusKey = box.contains(document.activeElement) ? document.activeElement.dataset.key : '';
  const wasOpen = !!box.querySelector('details[open]');
  box.innerHTML = '';
  box.hidden = !show;
  if (!show) return;
  const s = getSoup();
  const inner = el('div', 'box');
  // 押すと選べるボタン（選んだものは ✓ とオレンジ）
  const chip = (label, key, on, onPick) => {
    const b = el('button', 'chip small');
    b.type = 'button';
    b.dataset.key = key;
    b.setAttribute('aria-pressed', String(on));
    const check = el('span', 'check', '✓');
    check.setAttribute('aria-hidden', 'true');
    b.appendChild(check);
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', () => { onPick(); renderDetail(); });
    return b;
  };
  const group = (parent, title, chips) => {
    parent.appendChild(el('p', 'ing-group', title));
    const row = el('div', 'chips soup-chips');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title);
    chips.forEach((c) => row.appendChild(c));
    parent.appendChild(row);
  };
  const toggle = (list, n) => (list.includes(n) ? list.filter((x) => x !== n) : list.concat(n));

  inner.appendChild(el('h2', 'box-h', '味を選ぶ'));
  [...new Set(SOUP_FLAVORS.map((f) => f.group))].forEach((g) => {
    group(inner, g, SOUP_FLAVORS.filter((f) => f.group === g)
      .map((f) => chip(f.name, f.id, f.id === s.flavor, () => saveSoup(Object.assign(s, { flavor: f.id })))));
  });
  group(inner, '足すとおかずになる', SOUP_EXTRAS
    .map((n) => chip(n, 'x-' + n, s.extras.includes(n), () => saveSoup(Object.assign(s, { extras: toggle(s.extras, n) })))));

  // 野菜は数が多いので、ふだんは閉じておく（まだ選んでいないときは開いておく）
  const details = el('details', 'soup-vegs');
  details.open = wasOpen || !s.vegs.length;
  details.appendChild(el('summary', '', '入れる野菜：' + (s.vegs.length ? s.vegs.join('・') : 'まだ選んでいません')));
  const row = el('div', 'chips soup-chips');
  soupVegNames().forEach((n) => row.appendChild(chip(n, 'v-' + n, s.vegs.includes(n), () => saveSoup(Object.assign(s, { vegs: toggle(s.vegs, n) })))));
  details.appendChild(row);
  inner.appendChild(details);
  box.appendChild(inner);
  // 描き直したあとも、押したボタンにキーボードの位置を残す
  const back = focusKey && [...box.querySelectorAll('[data-key]')].find((b) => b.dataset.key === focusKey);
  if (back) back.focus({ preventScroll: true });
}

// 出どころのタグは、外から取り込んだレシピ（YouTube・Instagram・Web）だけに付ける
const EXTERNAL_SOURCES = ['YouTube', 'Instagram', 'Web'];
const isExternal = (r) => EXTERNAL_SOURCES.includes(r.src);

// 料理のイラストを img で返す（料理名は文字で出ているので alt は空にして読み上げでは飛ばす）
function illustrationImg(r, size) {
  const ill = ILLUSTRATIONS.find((x) => x.no === r.ill);
  const img = document.createElement('img');
  img.src = 'img/dishes/' + (ill ? ill.file : '23-sauce.svg');
  img.width = size;
  img.height = size;
  img.alt = '';
  img.decoding = 'async';
  return img;
}

// 小さな要素を作る近道（文字は textContent で入れる）
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// 系統のラベル（「和」と表示し、読み上げでは「和食」と読む）
function systemTag(r) {
  if (!r.sys || r.sys === 'なし') return null;
  const tag = el('span', 'sys-tag', r.sys);
  tag.setAttribute('aria-hidden', 'true');
  const wrap = document.createDocumentFragment();
  wrap.appendChild(tag);
  wrap.appendChild(el('span', 'sr-only', SYSTEM_LABELS[r.sys] || r.sys));
  return wrap;
}

// 画面に出す買い足し食材：登録した買い足し＋材料にある「常備でオフ」の調味料。常備でオンの調味料は出さない
// （例：パン粉は初期オフなので、パン粉を使うレシピに「買い足し：パン粉」。設定でオンにすると消える）
let stockCache = { raw: null, on: new Set(), off: new Map() };
function stockState() {
  const raw = JSON.stringify(store.get('stock', null));
  if (stockCache.raw !== raw) {
    const on = new Set();
    const off = new Map(); // そろえた名前・別名 → 調味料の名前
    getStockList().forEach((s) => {
      if (s.on) on.add(s.name);
      else [s.name].concat(s.words).forEach((w) => off.set(normalizeWord(w), s.name));
    });
    stockCache = { raw, on, off };
  }
  return stockCache;
}
function displayBuy(r) {
  const { on, off } = stockState();
  const list = (r.buy || []).filter((b) => !on.has(b));
  (r.ings || []).forEach((ing) => {
    const name = off.get(normalizeWord(ing.n)) || off.get(normalizeWord(String(ing.n).replace(/（.*?）|\(.*?\)/g, '')));
    if (name && !list.includes(name)) list.push(name);
  });
  return list;
}

// 料理のカード（どの一覧も同じ形）。extra は右下に足す要素（「あと1つ」の食材など）
function recipeCard(r, extra) {
  const card = el('button', 'card');
  card.type = 'button';
  card.dataset.open = r.id;

  const ill = el('span', 'ill');
  ill.setAttribute('aria-hidden', 'true');
  ill.appendChild(illustrationImg(r, 44));
  card.appendChild(ill);

  const body = el('span', 'body');
  body.appendChild(el('span', 'name', r.name));
  const meta = el('span', 'meta');
  const sys = systemTag(r);
  if (sys) meta.appendChild(sys);
  if (r.kind) meta.appendChild(el('span', '', r.kind));
  if (r.time) meta.appendChild(el('span', '', r.time + '分'));
  if (isExternal(r)) meta.appendChild(el('span', 'src-tag', r.src));
  const buyList = displayBuy(r);
  if (buyList.length) {
    const buy = el('span', 'buy');
    buy.innerHTML = '<svg class="buy-icon" aria-hidden="true"><use href="#i-cart"/></svg>';
    buy.appendChild(el('span', 'sr-only', '買い足し：'));
    buy.appendChild(document.createTextNode(buyList.join('・')));
    meta.appendChild(buy);
  }
  if (extra) meta.appendChild(extra);
  body.appendChild(meta);
  card.appendChild(body);
  return card;
}

// 0件・空のときの表示（イラスト・題・説明・ボタン）
function emptyState({ image, title, text, buttons = [] }) {
  const box = el('div', 'empty');
  const img = document.createElement('img');
  img.src = 'img/empty/' + image;
  img.width = 140;
  img.height = 120;
  img.alt = '';
  box.appendChild(img);
  box.appendChild(el('p', 'title', title));
  if (text) box.appendChild(el('p', 'muted', text));
  buttons.forEach((b) => {
    const btn = el('button', b.primary ? 'btn' : 'btn-sub', b.label);
    btn.type = 'button';
    btn.addEventListener('click', b.onClick);
    box.appendChild(btn);
  });
  return box;
}

// 横並びの切り替え（すべて・主菜・副菜…）を描く
function renderSegment(container, options, current, onPick) {
  container.innerHTML = '';
  options.forEach((label) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(label === current));
    b.addEventListener('click', () => onPick(label));
    container.appendChild(b);
  });
}

// レシピ詳細を開く（中身はステップ3で作る）
function openDetail(id) {
  const r = findRecipe(id);
  if (!r) { showToast('このレシピは見つかりませんでした'); return; }
  if (r.id === SOUP_ID && r.soup) fillSoupFromPick();
  view.detailId = id;
  go('detail');
}
/* ---------------------------------------------------------
   人数に合わせた分量の計算（ステップ3）
   材料 { n 名前, a 数字の前（大さじ など）, q 数値の文字（1/2・1と1/2・1〜2）, b 数字の後ろ（g・個（300g） など） }
   --------------------------------------------------------- */
// 「1と1/2」「1/2」「1.5」を数にする（読めなければ NaN）
function parseQuantity(text) {
  const s = String(text).trim();
  let m = s.match(/^(\d+)と(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
// 数を読みやすい形にする。小さい数は 1/4・1/3・1/2・2/3・3/4 に、大きい数は整数（50以上は5きざみ）に丸める
// approx は丸めて値が変わったか（変わったら「くらい」を付ける）
function formatQuantity(v) {
  if (Math.abs(v - Math.round(v)) < 1e-9) return { text: String(Math.round(v)), approx: false };
  if (v >= 10) {
    const n = v >= 50 ? Math.round(v / 5) * 5 : Math.round(v);
    return { text: String(n), approx: true };
  }
  const whole = Math.floor(v);
  const frac = v - whole;
  const options = [[0, ''], [1 / 4, '1/4'], [1 / 3, '1/3'], [1 / 2, '1/2'], [2 / 3, '2/3'], [3 / 4, '3/4'], [1, '']];
  let best = options[0];
  options.forEach((o) => { if (Math.abs(frac - o[0]) < Math.abs(frac - best[0])) best = o; });
  const w = best[0] === 1 ? whole + 1 : whole;
  const approx = Math.abs(frac - best[0]) > 0.01;
  if (!w && !best[1]) return { text: '1/4', approx: true }; // 0 にはしない（ごく少量）
  return { text: best[1] ? (w ? w + 'と' + best[1] : best[1]) : String(w), approx };
}
// 材料1つ分の分量の文字（ratio＝表示する人数÷元の人数）
function scaleAmount(ing, ratio) {
  if (!ing.q) return ing.a || ''; // 「少々」「適量」などはそのまま
  if (ratio === 1) return (ing.a || '') + ing.q + (ing.b || '');
  const parts = String(ing.q).split('〜').map(parseQuantity);
  if (parts.some((p) => Number.isNaN(p))) return (ing.a || '') + ing.q + (ing.b || ''); // 読めない数は変えない
  let approx = false;
  const qText = parts.map((p) => { const f = formatQuantity(p * ratio); approx = approx || f.approx; return f.text; }).join('〜');
  // 後ろの部分は「単位」と「（ ）の補足」に分ける。補足の中の「300g」「約100g」も計算する
  const b = ing.b || '';
  const cut = b.indexOf('（');
  const unit = cut < 0 ? b : b.slice(0, cut);
  let note = cut < 0 ? '' : b.slice(cut);
  note = note.replace(/（(約)?(\d+(?:\.\d+)?)(g|ml|cc)）/, (all, about, num, u) => {
    const f = formatQuantity(Number(num) * ratio);
    return '（' + (about || '') + f.text + u + '）';
  });
  return (ing.a || '') + qText + unit + (approx ? 'くらい' : '') + note;
}
// 人数：詳細で変えた人数をレシピごとに覚える（保存場所：ブラウザの中）
function getServings(r) {
  const saved = store.get('servings', {});
  const n = saved && saved[r.id];
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : (r.sv || 2);
}
function setServings(r, n) {
  const saved = store.get('servings', {}) || {};
  saved[r.id] = n;
  store.set('servings', saved);
}
// 材料の一覧を描く（調理モードでも使う）
function renderIngredientList(container, r) {
  const ratio = getServings(r) / (r.sv || 2);
  container.innerHTML = '';
  let group = '';
  (r.ings || []).forEach((ing) => {
    if (ing.g && ing.g !== group) container.appendChild(el('p', 'ing-group', ing.g));
    group = ing.g || '';
    const row = el('div', 'ing-row');
    row.appendChild(el('span', 'ing-name', ing.n));
    row.appendChild(el('span', 'amount', scaleAmount(ing, ratio)));
    container.appendChild(row);
  });
  if (!(r.ings || []).length) container.appendChild(el('p', 'muted', '材料は入っていません'));
}

/* ---------------------------------------------------------
   レシピ詳細
   --------------------------------------------------------- */
function renderDetail() {
  const r = findRecipe(view.detailId);
  if (!r) { goBack(); return; }

  // イラスト・料理名
  const art = $('detail-art');
  art.innerHTML = '';
  art.appendChild(illustrationImg(r, 140));
  $('h-detail').textContent = r.name;
  renderSoupPanel(!!r.soup);
  $('m-edit').hidden = !!r.soup; // 味と野菜を画面で選ぶ料理なので、編集は出さない

  // タグ：系統・種類・時間・出どころ（外部のレシピだけ）・買い足し
  const tags = $('detail-tags');
  tags.innerHTML = '';
  const addTag = (text, srText) => {
    const t = el('span', 'chip tag', text);
    if (srText) { t.setAttribute('aria-hidden', 'true'); tags.appendChild(el('span', 'sr-only', srText)); }
    tags.appendChild(t);
  };
  if (r.sys && r.sys !== 'なし') addTag(r.sys, SYSTEM_LABELS[r.sys]);
  if (r.kind) addTag(r.kind);
  if (r.time) addTag(r.time + '分');
  if (isExternal(r)) addTag(r.src);
  if (displayBuy(r).length) addTag('買い足し：' + displayBuy(r).join('・'));

  // 外部のレシピは、料理名の下に元のレシピへのリンクを必ず出す
  const urlBox = $('detail-url');
  urlBox.innerHTML = '';
  const safeUrl = normalizeUrl(r.url);
  urlBox.hidden = !safeUrl;
  if (safeUrl) {
    let host = '';
    try { host = new URL(safeUrl).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
    const a = el('a', 'link url-link');
    a.href = safeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-web"/></svg>';
    a.appendChild(document.createTextNode('元のレシピを見る' + (host ? '（' + host + '）' : '')));
    a.appendChild(el('span', 'sr-only', '新しいタブで開きます'));
    urlBox.appendChild(a);
  }

  // 人数と材料
  const sv = getServings(r);
  $('sv-out').textContent = sv + '人前';
  $('sv-minus').disabled = sv <= 1;
  $('sv-plus').disabled = sv >= 10;
  $('sv-note').hidden = sv === (r.sv || 2);
  renderIngredientList($('detail-ings'), r);

  // 作り方
  const steps = $('detail-steps');
  steps.innerHTML = '';
  (r.steps || []).forEach((s) => steps.appendChild(el('li', '', s)));
  $('detail-nosteps').hidden = (r.steps || []).length > 0;
  // 人数を変えたとき：作り方の文の中の分量は元の人数のままなので、そう伝える
  $('steps-sv-note').hidden = sv === (r.sv || 2) || !(r.steps || []).length;
  $('steps-sv-note').textContent = '作り方の中の分量は' + (r.sv || 2) + '人前のものです。材料の分量に合わせてください';

  // メモ
  $('detail-memo-wrap').hidden = !r.memo;
  $('detail-memo').textContent = r.memo || '';

  renderDetailDock(r);
}
// 画面下の「調理」「＋ 献立に入れる」（中身の動きはステップ4・5で入れる）
function renderDetailDock(r) {
  setDock('');
  const cookBtn = el('button', 'btn-sub btn-cook');
  cookBtn.type = 'button';
  cookBtn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg>';
  cookBtn.appendChild(document.createTextNode('調理'));
  cookBtn.addEventListener('click', () => {
    // 今日の献立から開いた料理なら、献立の料理を上のタブで切り替えられるようにする
    const ids = getToday().items.map((x) => x.id);
    if (view.tab === 'today' && ids.includes(r.id)) openCook(ids, ids.indexOf(r.id));
    else openCook([r.id], 0);
  });
  // 献立に入っていれば「✓ 献立に入っています」（押すと外す）、なければ「＋ 献立に入れる」
  const inToday = isInToday(r.id);
  const add = el('button', inToday ? 'btn in-today' : 'btn', inToday ? '✓ 献立に入っています' : '＋ 献立に入れる');
  add.type = 'button';
  if (inToday) add.setAttribute('aria-label', '献立に入っています。押すと献立から外します');
  add.addEventListener('click', () => {
    if (isInToday(r.id)) {
      removeFromToday(r.id);
      renderDetailDock(r);
      showToast('「' + r.name + '」を献立から外しました');
      return;
    }
    const n = addToToday(r);
    renderDetailDock(r);
    // 入れたあとは「もう1品探す」「今日の献立を見る」を選べる（案内の間は下の大きいボタンを隠す）
    showToast('今日の献立に入れました（' + n + '品）', {
      actions: [
        { label: 'もう1品探す', onClick: findOneMore },
        { label: '今日の献立を見る', solid: true, onClick: () => { view.history = []; go('today'); } },
      ],
    });
  });
  $('dock-action').appendChild(cookBtn);
  $('dock-action').appendChild(add);
}
RENDERERS.detail = renderDetail;
// 人数の − ＋（1〜10人前）
function changeServings(delta) {
  const r = findRecipe(view.detailId);
  if (!r) return;
  const n = Math.min(10, Math.max(1, getServings(r) + delta));
  setServings(r, n);
  renderDetail();
}
$('sv-minus').addEventListener('click', () => changeServings(-1));
$('sv-plus').addEventListener('click', () => changeServings(1));
// 「…」メニューの編集・削除（ステップ6で入れる）
// 「…」メニューの「編集する」「削除する」はステップ6の部分でつなぐ
// カードを押したら詳細へ（どの画面のカードでも）
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-open]');
  if (c) openDetail(c.dataset.open);
});

/* ---------------------------------------------------------
   レシピ帳：検索（料理名・主な食材・別名）と種類の絞り込み
   --------------------------------------------------------- */
let bookFilter = 'すべて';
function matchesQuery(r, query) {
  if (!query) return true;
  const q = normalizeWord(query);
  if (normalizeWord(r.name).includes(q)) return true;
  // 「豚こま」→「豚肉」のように、別名を食材ボタンの名前に直してから比べる
  const canonical = resolveWord(query);
  return (r.main || []).some((m) => m === canonical || normalizeWord(m).includes(q));
}
function renderBook() {
  renderSegment($('book-filter'), ['すべて'].concat(KINDS), bookFilter, (k) => { bookFilter = k; renderBook(); });

  const query = $('book-q').value.trim();
  const all = getAllRecipes();
  const list = all.filter((r) => (bookFilter === 'すべて' || r.kind === bookFilter) && matchesQuery(r, query));
  const body = $('book-body');
  body.innerHTML = '';

  const toRegister = { label: 'レシピを登録する', onClick: () => go('register') };
  if (!all.length) {
    body.appendChild(emptyState({ image: 'empty-memo.svg', title: 'まだありません', text: 'SNSやWebで見つけたレシピを登録してみましょう', buttons: [toRegister] }));
    return;
  }
  if (!list.length) {
    body.appendChild(query
      ? emptyState({ image: 'empty-memo.svg', title: '「' + query + '」は見つかりません', text: 'レシピを登録するか、Webで探してみましょう', buttons: [toRegister] })
      : emptyState({ image: 'empty-memo.svg', title: '「' + bookFilter + '」のレシピはまだありません', buttons: [toRegister] }));
    return;
  }

  const section = el('div', 'section');
  const count = el('p', 'muted count', list.length + '件');
  count.setAttribute('role', 'status'); // 件数の変化を読み上げに伝える
  section.appendChild(count);
  const ul = el('div', 'list');
  list.forEach((r) => ul.appendChild(recipeCard(r)));
  section.appendChild(ul);
  body.appendChild(section);
}
RENDERERS.book = renderBook;
$('book-q').addEventListener('input', renderBook);

/* =========================================================
   ステップ2：食材を選ぶ → 作れる料理
   ========================================================= */

// 選んでいる食材（保存しない：アプリを開くたびに空から。「もう1品探す」で戻ったときはそのまま）
const pick = {
  selected: new Set(),
  cat: '肉',          // 開いたときのカテゴリ
  kind: 'すべて',     // 作れる料理の絞り込み
};

// 食材ボタンの一覧（基本の61種＋設定で足した食材。足す仕組みはステップ8）
function getAllIngredients() {
  const custom = store.get('customIngredients', []);
  // 自分で足した食材が、あとから基本の食材に入ったとき（里芋など）は、ボタンが2つ並ばないように除く
  const added = Array.isArray(custom) ? custom.filter((c) => !INGREDIENTS.some((i) => i.name === c.name)) : [];
  return INGREDIENTS.concat(added.map((c) => ({ name: c.name, cat: c.cat, words: [] })));
}
// 常備調味料でオンのものの名前（設定で変えたものを使う）
function getStockOnNames() {
  return getStockList().filter((s) => s.on).map((s) => s.name);
}

/* ---------------------------------------------------------
   食材を選ぶ（ホーム）
   --------------------------------------------------------- */
function renderHome() {
  // カテゴリのタブ
  const tabs = $('cat-tabs');
  tabs.innerHTML = '';
  CATEGORIES.forEach((c) => {
    const b = el('button', 'cat', c);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(c === pick.cat));
    b.setAttribute('aria-controls', 'ing-panel');
    b.tabIndex = c === pick.cat ? 0 : -1;
    b.addEventListener('click', () => { pick.cat = c; $('ing-q').value = ''; renderHome(); });
    tabs.appendChild(b);
  });

  // 検索中は全カテゴリから探し、そうでなければ今のカテゴリの食材を出す
  const query = $('ing-q').value.trim();
  const all = getAllIngredients();
  let list;
  if (query) {
    const q = normalizeWord(query);
    const canonical = resolveWord(query);
    list = all.filter((ing) => ing.name === canonical
      || normalizeWord(ing.name).includes(q)
      || ing.words.some((w) => normalizeWord(w).includes(q)));
  } else {
    list = all.filter((ing) => ing.cat === pick.cat);
  }
  $('ing-panel').setAttribute('aria-label', query ? '「' + query + '」の検索結果' : pick.cat + 'の食材');
  $('ing-search-note').hidden = !query || !list.length;
  $('ing-search-note').textContent = query ? 'すべてのカテゴリから探しています' : '';

  // 食材ボタン（選んだものは ✓ とオレンジ）
  const chips = $('ing-chips');
  chips.innerHTML = '';
  list.forEach((ing) => {
    const b = el('button', 'chip');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(pick.selected.has(ing.name)));
    const check = el('span', 'check', '✓');
    check.setAttribute('aria-hidden', 'true');
    b.appendChild(check);
    b.appendChild(document.createTextNode(ing.name));
    b.addEventListener('click', () => {
      if (pick.selected.has(ing.name)) pick.selected.delete(ing.name);
      else pick.selected.add(ing.name);
      b.setAttribute('aria-pressed', String(pick.selected.has(ing.name)));
      updateHomeDock();
    });
    chips.appendChild(b);
  });

  // 検索で見つからないとき：設定から足せることを案内する
  const empty = $('ing-empty');
  empty.innerHTML = '';
  if (!list.length) {
    const box = el('div', 'empty');
    box.appendChild(el('p', 'title', '「' + query + '」は見つかりません'));
    box.appendChild(el('p', 'muted', '設定から食材を追加できます'));
    const b = el('button', 'btn-sub', '設定を開く');
    b.type = 'button';
    b.addEventListener('click', () => go('settings'));
    box.appendChild(b);
    empty.appendChild(box);
  }
  updateHomeDock();
}
// 画面下の「作れる料理を見る（N個）」。何も選んでいなければ押せない
function updateHomeDock() {
  if (view.current !== 'home') return;
  const n = pick.selected.size;
  setDock('', n ? '' : '食材を1つ以上選んでください');
  const b = el('button', 'btn', n ? '作れる料理を見る（' + n + '個）' : '作れる料理を見る');
  b.type = 'button';
  b.disabled = !n;
  if (!n) b.setAttribute('aria-describedby', 'dock-note');
  b.addEventListener('click', () => { if (pick.selected.size) go('results'); });
  $('dock-action').appendChild(b);
}
RENDERERS.home = renderHome;
$('ing-q').addEventListener('input', renderHome);
// カテゴリのタブは左右の矢印キーでも移れる
$('cat-tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const i = CATEGORIES.indexOf(pick.cat);
  const next = (i + (e.key === 'ArrowRight' ? 1 : CATEGORIES.length - 1)) % CATEGORIES.length;
  pick.cat = CATEGORIES[next];
  $('ing-q').value = '';
  renderHome();
  $('cat-tabs').children[next].focus();
});

/* ---------------------------------------------------------
   作れるかどうかの判定
   主な食材が「選んだ食材＋常備でオンの調味料」にすべてあれば「作れる」、1つだけ足りなければ「あと1つ」。
   トマトとトマト缶のように置き換えられる食材は、どちらかがあればよい。主な食材が0個のレシピ（ソース類）は出さない
   --------------------------------------------------------- */
function partnersOf(name) {
  const group = SUBSTITUTES.find((g) => g.includes(name));
  return group || [name];
}
function judgeRecipe(r, have) {
  // 余り野菜スープ：スープに合う野菜を1つでも選んでいれば作れる
  if (r.soup) {
    const vegs = soupVegNames().filter((n) => pick.selected.has(n));
    return vegs.length ? { missing: [], used: vegs.length } : null;
  }
  const main = r.main || [];
  if (!main.length) return null;
  const missing = main.filter((m) => !partnersOf(m).some((p) => have.has(p)));
  // 選んだ食材をいくつ使うか（並び順に使う）
  const used = main.filter((m) => partnersOf(m).some((p) => pick.selected.has(p))).length;
  return { missing, used };
}
function findMakeable() {
  const have = new Set([...pick.selected, ...getStockOnNames()]);
  const can = [], one = [];
  getAllRecipes().forEach((r) => {
    const j = judgeRecipe(r, have);
    if (!j || j.used === 0) return; // 選んだ食材を1つも使わない料理は出さない
    if (j.missing.length === 0) can.push({ r, used: j.used });
    else if (j.missing.length === 1) one.push({ r, used: j.used, miss: j.missing[0] });
  });
  // 選んだ食材を多く使う料理ほど上、同じなら調理時間が短い順（時間がないものは後ろ）
  const order = (a, b) => (b.used - a.used) || ((a.r.time || 999) - (b.r.time || 999));
  can.sort(order);
  one.sort(order);
  return { can, one };
}

/* ---------------------------------------------------------
   作れる料理
   --------------------------------------------------------- */
// 今日の献立に入っている料理には「✓ 献立に追加済み」を付ける
function addedMark(r) {
  return isInToday(r.id) ? el('span', 'added', '✓ 献立に追加済み') : null;
}
function renderResults() {
  if (!pick.selected.size) { go('home', { back: true }); return; }
  const { can, one } = findMakeable();
  const byKind = (x) => pick.kind === 'すべて' || x.r.kind === pick.kind;
  const canK = can.filter(byKind);
  const oneK = one.filter(byKind);

  // 数字のまとめと、選んだ食材（「変更」で食材を選ぶ画面へ）
  const sum = $('res-sum');
  sum.innerHTML = '';
  [[canK.length, '品 作れる'], [oneK.length, '品 あと1つ']].forEach(([n, label]) => {
    const d = el('div');
    d.appendChild(el('strong', '', String(n)));
    d.appendChild(el('span', '', label));
    sum.appendChild(d);
  });
  const selRow = el('div', 'selb');
  selRow.appendChild(el('span', '', [...pick.selected].join('・')));
  const change = el('button', 'link', '変更');
  change.type = 'button';
  change.setAttribute('aria-label', '選んだ食材を変更');
  change.addEventListener('click', () => go('home'));
  selRow.appendChild(change);
  sum.appendChild(selRow);

  renderSegment($('kind-filter'), ['すべて'].concat(KINDS), pick.kind, (k) => { pick.kind = k; renderResults(); });

  const body = $('results-body');
  body.innerHTML = '';

  // 1品も出ないとき：お皿と虫めがねのイラスト＋次にできること
  if (!can.length && !one.length) {
    $('res-sum').hidden = true;
    $('kind-filter').hidden = true;
    body.appendChild(emptyState({
      image: 'empty-search.svg',
      title: 'この食材で作れる料理が見つかりませんでした',
      text: '食材を増やすか、ネットで探してみましょう',
      buttons: [
        { label: '食材を変える', onClick: () => go('home') },
        { label: 'レシピを登録する', onClick: () => go('register') },
      ],
    }));
    return;
  }
  $('res-sum').hidden = false;
  $('kind-filter').hidden = false;

  // 「今ある材料で作れる」
  const s1 = el('div', 'section');
  const h1 = el('h2', 'section-title', '今ある材料で作れる');
  h1.appendChild(el('small', '', '常備の調味料も使います'));
  s1.appendChild(h1);
  if (canK.length) {
    const list = el('div', 'list');
    canK.forEach((x) => list.appendChild(recipeCard(x.r, addedMark(x.r))));
    s1.appendChild(list);
  } else {
    s1.appendChild(el('p', 'muted none-note', pick.kind === 'すべて' ? 'ありません' : '「' + pick.kind + '」はありません'));
  }
  body.appendChild(s1);

  // 「あと1つで作れる」（足りない食材を「＋〇〇」で出す）
  if (oneK.length) {
    const s2 = el('div', 'section');
    s2.appendChild(el('h2', 'section-title', 'あと1つで作れる'));
    const list = el('div', 'list');
    oneK.forEach((x) => {
      const miss = el('span', 'miss');
      miss.appendChild(el('span', 'sr-only', '足りない食材：'));
      miss.appendChild(document.createTextNode('＋' + partnersOf(x.miss).join('か')));
      const extra = document.createDocumentFragment();
      extra.appendChild(miss);
      const mark = addedMark(x.r);
      if (mark) extra.appendChild(mark);
      list.appendChild(recipeCard(x.r, extra));
    });
    s2.appendChild(list);
    body.appendChild(s2);
  }
}
RENDERERS.results = renderResults;

/* ---------------------------------------------------------
   Webで探す：選んだ食材でレシピサイトの検索結果を新しいタブで開く
   --------------------------------------------------------- */
const WEB_SITES = [
  { label: 'クックパッドで探す', url: (q) => 'https://cookpad.com/jp/search/' + encodeURIComponent(q) },
  { label: 'クラシルで探す', url: (q) => 'https://www.kurashiru.com/search?query=' + encodeURIComponent(q) },
  { label: 'Googleで探す', url: (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q + ' レシピ') },
];
let webReturnFocus = null;
function openWebSheet() {
  // 「手羽先・手羽元」のようなまとめ名は、検索では最初の言葉だけにする
  const words = [...pick.selected].map((n) => n.split('・')[0]);
  const query = words.join(' ');
  $('web-text').textContent = query ? '「' + query + '」で検索します。新しいタブで開きます。' : '食材を選ぶと、その食材で検索できます。';
  const links = $('web-links');
  links.innerHTML = '';
  WEB_SITES.forEach((s) => {
    const a = el('a', 'btn-sub sheet-link', s.label);
    a.href = s.url(query || '献立');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.addEventListener('click', closeWebSheet);
    links.appendChild(a);
  });
  webReturnFocus = document.activeElement;
  $('web-sheet').hidden = false;
  links.firstChild.focus();
}
function closeWebSheet() {
  $('web-sheet').hidden = true;
  if (webReturnFocus && webReturnFocus.focus) webReturnFocus.focus();
}
$('web-search').addEventListener('click', openWebSheet);
$('web-close').addEventListener('click', closeWebSheet);
$('web-sheet').addEventListener('click', (e) => { if (e.target === $('web-sheet')) closeWebSheet(); });
$('web-sheet').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeWebSheet(); return; }
  if (e.key !== 'Tab') return;
  // 開いている間は、Tab で後ろの画面へ出ないよう中で回す
  const items = [...$('web-sheet').querySelectorAll('a[href], button')].filter((x) => x.offsetParent);
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* =========================================================
   ステップ4：今日の献立とこれまでの献立
   保存の形（ブラウザの中）：
     today   … { date: '2026-12-18', items: [料理の控え, …] }（入れた順）
     history … [{ date: '2026-12-17', items: [料理の控え, …] }, …]（新しい順）
   料理の控え：{ id, name, ill, sys, kind, time }。レシピを消しても、履歴に料理名とイラストが残るようにするため
   日付は朝4時で切り替える（夜遅い夕食の途中で「今日の献立」が履歴へ移らないように）
   ========================================================= */
const DAY_START_HOUR = 4;

// 「アプリの今日」の日付（朝4時より前は前の日として扱う）
function appToday(now = new Date()) {
  const d = new Date(now.getTime() - DAY_START_HOUR * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
// 「2026-12-18」→「12月18日（金）」
function formatDay(dateText) {
  const m = String(dateText).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(dateText);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() + 1 + '月' + d.getDate() + '日（' + '日月火水木金土'[d.getDay()] + '）';
}
// 料理の控えを作る
function snapshotOf(r) {
  return { id: r.id, name: r.name, ill: r.ill, sys: r.sys, kind: r.kind, time: r.time || null };
}
// 壊れた保存データでも画面が止まらないように、形を確かめながら読む
function readMenu(value) {
  const ok = value && typeof value.date === 'string' && Array.isArray(value.items);
  return ok ? { date: value.date, items: value.items.filter((x) => x && x.id && x.name) } : null;
}
function getHistory() {
  const list = store.get('history', []);
  return Array.isArray(list) ? list.map(readMenu).filter(Boolean) : [];
}
// 今日の献立を読む。日付が変わっていたら、前の日の献立を履歴へ移して今日を空にする
function getToday() {
  const today = appToday();
  const saved = readMenu(store.get('today', null));
  if (saved && saved.date === today) return saved;
  if (saved && saved.items.length) {
    const history = getHistory().filter((h) => h.date !== saved.date);
    history.unshift(saved);
    history.sort((a, b) => (a.date < b.date ? 1 : -1)); // 新しい順
    store.set('history', history);
  }
  const fresh = { date: today, items: [] };
  store.set('today', fresh);
  return fresh;
}
function saveToday(menu) {
  store.set('today', menu);
  updateTodayBadge();
}
function isInToday(id) {
  return getToday().items.some((x) => x.id === id);
}
// 下のタブ「今日の献立」の件数
function updateTodayBadge() {
  const n = readMenu(store.get('today', null));
  const count = n && n.date === appToday() ? n.items.length : 0;
  const badge = $('today-badge');
  badge.textContent = String(count);
  badge.hidden = !count;
  // 読み上げでは「今日の献立 2品」と伝える
  badge.setAttribute('aria-label', count + '品');
}

// 献立に入れる（リストの最後に加わる）／外す
function addToToday(r) {
  const menu = getToday();
  if (!menu.items.some((x) => x.id === r.id)) menu.items.push(snapshotOf(r));
  saveToday(menu);
  return menu.items.length;
}
// 消したあとに描き直すと、キーボードの位置が先頭に戻ってしまう。同じ順番のボタン（なければ前のもの）か、画面の見出しに移す
function focusAfterRemove(selector, index, headingId) {
  const buttons = [...document.querySelectorAll(selector)];
  const next = buttons[Math.min(index, buttons.length - 1)];
  if (next) { next.focus(); return; }
  const h = $(headingId);
  h.setAttribute('tabindex', '-1');
  h.focus();
}
function removeFromToday(id) {
  const menu = getToday();
  menu.items = menu.items.filter((x) => x.id !== id);
  saveToday(menu);
}
// 「もう1品探す」：選んでいる食材はそのままで、食材を選ぶ画面へ
function findOneMore() {
  view.history = [];
  go('home');
}

/* ---------------------------------------------------------
   控えから作ったカード：レシピが残っていれば最新の内容で、消されていれば控えで出す
   --------------------------------------------------------- */
function menuCard(item) {
  const r = findRecipe(item.id);
  // 余り野菜スープは、その日に選んだ味の名前のまま出す
  if (r && r.soup) return recipeCard(Object.assign({}, r, { name: item.name, sys: item.sys, ill: item.ill, time: item.time }));
  if (r) return recipeCard(r);
  const card = recipeCard(Object.assign({}, item, { buy: [], src: '' }));
  card.removeAttribute('data-open'); // 消されたレシピは開けない
  card.classList.add('gone');
  card.disabled = true;
  card.querySelector('.meta').appendChild(el('span', '', 'レシピは削除済み'));
  return card;
}

/* ---------------------------------------------------------
   今日の献立
   --------------------------------------------------------- */
function renderToday() {
  const menu = getToday();
  $('today-date').textContent = formatDay(menu.date).replace(/（.*）/, '') + 'の献立' + (menu.items.length ? '　' + menu.items.length + '品' : '');
  const body = $('today-body');
  body.innerHTML = '';
  updateTodayBadge();

  if (!menu.items.length) {
    body.appendChild(emptyState({
      image: 'empty-chopsticks.svg',
      title: '今日作る料理を選びましょう',
      text: '食材から探して「今日の献立に入れる」を押すと、ここに並びます',
    }));
    const b = el('button', 'btn', '食材から探す');
    b.type = 'button';
    b.addEventListener('click', findOneMore);
    $('dock-action').appendChild(b);
    return;
  }

  const section = el('div', 'section');
  const list = el('div', 'list');
  menu.items.forEach((item) => {
    const row = el('div', 'card-row');
    row.appendChild(menuCard(item));
    const rm = el('button', 'link remove', '外す');
    rm.type = 'button';
    rm.setAttribute('aria-label', item.name + 'を献立から外す');
    rm.addEventListener('click', () => {
      const index = [...document.querySelectorAll('#s-today .remove')].indexOf(rm);
      removeFromToday(item.id);
      renderToday();
      focusAfterRemove('#s-today .remove', index, 'h-today');
      showToast('「' + item.name + '」を外しました');
    });
    row.appendChild(rm);
    list.appendChild(row);
  });
  section.appendChild(list);
  const more = el('button', 'btn-sub full more-btn');
  more.type = 'button';
  more.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg>';
  more.appendChild(document.createTextNode('もう1品探す'));
  more.addEventListener('click', findOneMore);
  section.appendChild(more);
  body.appendChild(section);

  // 献立の料理をまとめて調理モードで見る（上のタブで料理を切り替えられる）
  const cookBtn = el('button', 'btn');
  cookBtn.type = 'button';
  cookBtn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-play"/></svg>';
  cookBtn.appendChild(document.createTextNode('調理を始める'));
  cookBtn.addEventListener('click', () => openCook(menu.items.map((x) => x.id), 0));
  $('dock-action').appendChild(cookBtn);
}
RENDERERS.today = renderToday;

/* ---------------------------------------------------------
   これまでの献立
   --------------------------------------------------------- */
function renderHistory() {
  getToday(); // 日付が変わっていれば、ここで履歴へ移す
  const history = getHistory();
  const body = $('history-body');
  body.innerHTML = '';
  if (!history.length) {
    body.appendChild(emptyState({ image: 'empty-memo.svg', title: 'まだ記録がありません', text: '今日の献立を登録すると、ここに残ります' }));
    return;
  }
  history.forEach((day) => {
    const section = el('div', 'section');
    const head = el('div', 'day-head');
    const dayText = formatDay(day.date);
    head.appendChild(el('h2', '', dayText));
    const del = el('button', 'link', '削除');
    del.type = 'button';
    del.setAttribute('aria-label', dayText.replace(/（.*）/, '') + 'の献立を削除');
    del.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: dayText.replace(/（.*）/, '') + 'の献立を削除しますか？',
        text: 'この日の記録が消えます。レシピは消えません。',
        okLabel: '削除する',
        danger: true,
      });
      if (!ok) return;
      const index = [...document.querySelectorAll('#s-history .day-head .link')].indexOf(del);
      store.set('history', getHistory().filter((h) => h.date !== day.date));
      renderHistory();
      focusAfterRemove('#s-history .day-head .link', index, 'h-history');
      showToast('削除しました');
    });
    head.appendChild(del);
    section.appendChild(head);
    const list = el('div', 'list');
    day.items.forEach((item) => list.appendChild(menuCard(item)));
    section.appendChild(list);
    body.appendChild(section);
  });
}
RENDERERS.history = renderHistory;

/* =========================================================
   ステップ5：調理モード
   手順を1つずつ大きく表示。左右のフリック・画面の左右の端のタップ・矢印キーで移動（前へ・次へのボタンは置かない）
   今日の献立から始めたときは、上のタブで料理を切り替えられる（料理ごとに進んだ手順を覚える）
   調理中は画面が暗くならないようにする（Wake Lock：対応していないブラウザでは何もしない）
   ========================================================= */
const cook = {
  ids: [],          // 作る料理の id（献立から始めたときは複数）
  idx: 0,           // いま見ている料理
  steps: {},        // 料理ごとの今の手順（0から）。アプリを開いている間は覚えておく
  list: false,      // 一覧表示か
  done: false,      // 「完成！」を出しているか
  returnFocus: null,
  wakeLock: null,
};

function cookRecipe() {
  return findRecipe(cook.ids[cook.idx]);
}

// 調理モードを開く
function openCook(ids, idx = 0) {
  cook.ids = ids.filter((id) => findRecipe(id)); // 削除されたレシピは除く
  if (!cook.ids.length) { showToast('作り方を見られるレシピがありません'); return; }
  cook.idx = Math.min(idx, cook.ids.length - 1);
  cook.list = false;
  cook.done = false;
  cook.returnFocus = document.activeElement;
  hideToast();
  $('cook').hidden = false;
  // 後ろの画面は、読み上げやキーボードで触れないようにする
  [...$('app').children].forEach((c) => { if (c.id !== 'cook' && c.id !== 'toast' && c.id !== 'dialog-bg') c.inert = true; });
  renderCook();
  $('cook-close').focus();
  requestWakeLock();
}
function closeCook() {
  $('cook').hidden = true;
  [...$('app').children].forEach((c) => { c.inert = false; });
  releaseWakeLock();
  if (cook.returnFocus && cook.returnFocus.focus) cook.returnFocus.focus();
}

function renderCook() {
  const r = cookRecipe();
  if (!r) { closeCook(); return; }
  const steps = r.steps || [];
  const total = steps.length;
  const step = Math.min(cook.steps[r.id] || 0, Math.max(total - 1, 0));

  // 上：料理の切り替え（1品だけなら料理名）
  const dishes = $('cook-dishes');
  dishes.innerHTML = '';
  if (cook.ids.length > 1) {
    cook.ids.forEach((id, i) => {
      const x = findRecipe(id);
      const b = el('button', 'dish', x.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(i === cook.idx));
      b.addEventListener('click', () => { cook.idx = i; cook.done = false; renderCook(); });
      dishes.appendChild(b);
    });
  } else {
    dishes.appendChild(el('span', 'cook-title', r.name));
  }

  // 進み具合
  // 見た目は「1 / 5」、読み上げでは「手順1 / 5」
  const count = $('cook-count');
  count.textContent = '';
  if (total && cook.done) count.textContent = '完成';
  else if (total) { count.appendChild(el('span', 'sr-only', '手順')); count.appendChild(document.createTextNode((step + 1) + ' / ' + total)); }
  $('cook-bar').style.width = total ? ((cook.done ? total : step + 1) / total * 100) + '%' : '0';
  $('cook-mode').setAttribute('aria-pressed', String(cook.list));
  $('cook-mode').hidden = !total;

  // 材料（詳細で変えた人数を反映）
  $('cook-sv').textContent = getServings(r) + '人前';
  renderIngredientList($('cook-ings'), r);

  // 一覧表示
  $('cook-stage').hidden = cook.list;
  $('cook-hint').hidden = cook.list || !total || cook.done;
  $('cook-list').hidden = !cook.list;
  if (cook.list) {
    const list = $('cook-list');
    list.innerHTML = '';
    steps.forEach((s, i) => {
      const b = el('button', '', (i + 1) + '. ' + s);
      b.type = 'button';
      if (i === step) b.setAttribute('aria-current', 'step');
      b.addEventListener('click', () => { cook.steps[r.id] = i; cook.list = false; cook.done = false; renderCook(); });
      list.appendChild(b);
    });
    const current = list.querySelector('[aria-current]');
    if (current) current.scrollIntoView({ block: 'center' });
    return;
  }

  // 1つずつ表示
  $('cook-done').hidden = !cook.done;
  $('cook-no').hidden = cook.done;
  $('cook-text').hidden = cook.done;
  $('edge-l').hidden = cook.done;
  $('edge-r').hidden = cook.done;
  if (!total) {
    $('cook-no').textContent = '';
    $('cook-text').textContent = '作り方は入っていません。元のレシピを見てください。';
    return;
  }
  if (cook.done) { renderCookDone(r); return; }
  $('cook-no').textContent = '手順' + (step + 1);
  $('cook-text').textContent = steps[step];
}

// 最後の手順のあと：「完成！」とイラスト。次の料理があれば「次の料理へ」
function renderCookDone(r) {
  const ill = ILLUSTRATIONS.find((x) => x.no === r.ill);
  $('cook-done-img').src = 'img/dishes/' + (ill ? ill.file : '23-sauce.svg');
  $('cook-done-title').textContent = r.name + ' 完成！';
  const actions = $('cook-done-actions');
  actions.innerHTML = '';
  if (cook.idx < cook.ids.length - 1) {
    const next = el('button', 'btn', '次の料理へ');
    next.type = 'button';
    next.addEventListener('click', () => { cook.idx += 1; cook.done = false; renderCook(); });
    actions.appendChild(next);
  }
  const back = el('button', 'btn-sub', '最後の手順に戻る');
  back.type = 'button';
  back.addEventListener('click', () => { cook.done = false; renderCook(); });
  actions.appendChild(back);
  const end = el('button', cook.idx < cook.ids.length - 1 ? 'btn-sub' : 'btn', '調理モードを終わる');
  end.type = 'button';
  end.addEventListener('click', closeCook);
  actions.appendChild(end);
  actions.firstChild.focus();
}

// 手順を進める（+1）・戻す（-1）
function moveStep(delta) {
  const r = cookRecipe();
  if (!r || cook.list || cook.done) return;
  const total = (r.steps || []).length;
  if (!total) return;
  const next = (cook.steps[r.id] || 0) + delta;
  if (next < 0) { // 最初の手順より前はない：少し揺らして知らせる
    const stage = $('cook-stage');
    stage.classList.remove('shake');
    void stage.offsetWidth;
    stage.classList.add('shake');
    return;
  }
  if (next >= total) { cook.done = true; renderCook(); return; }
  cook.steps[r.id] = next;
  renderCook();
}

// 画面の左右の端のタップ
let swipeHandled = false;
$('edge-l').addEventListener('click', () => { if (swipeHandled) { swipeHandled = false; return; } moveStep(-1); });
$('edge-r').addEventListener('click', () => { if (swipeHandled) { swipeHandled = false; return; } moveStep(1); });
// 左右のフリック（左へ払うと次、右へ払うと前）。縦の動きが大きいときはスクロールとみなす
let swipeStart = null;
$('cook-stage').addEventListener('pointerdown', (e) => { swipeStart = { x: e.clientX, y: e.clientY }; swipeHandled = false; });
$('cook-stage').addEventListener('pointerup', (e) => {
  if (!swipeStart) return;
  const dx = e.clientX - swipeStart.x;
  const dy = e.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
    swipeHandled = true; // 端のボタンの上で払ったときに、タップとして二重に動かないように
    setTimeout(() => { swipeHandled = false; }, 400);
    moveStep(dx < 0 ? 1 : -1);
  }
});
$('cook-stage').addEventListener('pointercancel', () => { swipeStart = null; });
$('cook-close').addEventListener('click', closeCook);
$('cook-mode').addEventListener('click', () => { cook.list = !cook.list; cook.done = false; renderCook(); });
// キーボード：← → で移動、Esc で終了
document.addEventListener('keydown', (e) => {
  if ($('cook').hidden || !$('dialog-bg').hidden) return;
  if (e.key === 'ArrowRight') moveStep(1);
  else if (e.key === 'ArrowLeft') moveStep(-1);
  else if (e.key === 'Escape') closeCook();
});

/* ---------------------------------------------------------
   画面を消さない仕組み（Screen Wake Lock）
   対応していないブラウザや、電池が少ないときなど断られたときは、何もしない（調理モードはそのまま使える）
   アプリを裏に回すと自動で外れるので、戻ってきたらもう一度お願いする
   --------------------------------------------------------- */
async function requestWakeLock() {
  if (!('wakeLock' in navigator) || cook.wakeLock) return;
  try {
    cook.wakeLock = await navigator.wakeLock.request('screen');
    cook.wakeLock.addEventListener('release', () => { cook.wakeLock = null; });
  } catch (e) {
    cook.wakeLock = null;
  }
}
function releaseWakeLock() {
  if (cook.wakeLock) cook.wakeLock.release().catch(() => {});
  cook.wakeLock = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('cook').hidden) requestWakeLock();
});

// アプリを開いたまま朝4時をまたいだときのために、画面に戻ってきたら日付を確かめる
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  getToday();
  updateTodayBadge();
  if (view.current === 'today') renderToday();
});

/* =========================================================
   ステップ6：レシピを登録・編集（手入力）
   保存の形（ブラウザの中）：
     myRecipes     … 自分で登録・編集したレシピの一覧
     hiddenBundled … 編集・削除した同梱レシピの id（元の同梱レシピは隠す）
     draft         … 新しく登録するときの書きかけ（保存すると消える）
     unbacked      … 書き出していない新しいレシピの数（ステップ9のバックアップで0に戻す）
   同梱レシピを編集したときは、同じ id のまま自分のレシピとして保存し、元を隠す
   （今日の献立・これまでの献立・人数の記録がそのままつながるように）
   ========================================================= */
const reg = {
  editingId: null,   // 編集中のレシピの id（新しく登録するときは null）
  kind: '主菜',
  sys: '',
  ings: [],          // 主な食材（選んだ順）
  pickCat: '肉',     // 「＋ 食材を選ぶ」で見ているカテゴリ
  initial: '',       // 開いたときの内容（×で閉じるときに、変えたかどうかを比べる）
  ready: false,      // openRegister で準備済みか
  auto: new Set(),   // 自動で入れた項目（name・kind・ill・sys・ings）。「自動」の印を出す
  unknown: [],       // 食材ボタンにない材料（提案）
  season: [],        // 常備にない・オフの調味料（提案）
  undo: null,        // 自動で入れる前の内容（戻す用）
};

/* ---------------------------------------------------------
   材料の文字 ⇔ 材料のデータ
   1行に1つ「名前 分量」。【たれ】のような行は見出し（グループ）
   --------------------------------------------------------- */
const GROUP_LINE = /^[【［\[〈＜<■◆●]\s*(.+?)\s*[】］\]〉＞>]?$/;
// 分量の文字を「数字の前・数値・数字の後ろ」に分ける（例：大さじ1と1/2 → 大さじ／1と1/2／''）
function splitAmount(text) {
  const s = String(text || '').trim()
    .replace(/[０-９．／]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)) // 全角の数字→半角
    .replace(/[~～]/g, '〜');
  const num = '\\d+(?:\\.\\d+)?(?:と\\d+\\/\\d+|\\/\\d+)?';
  const m = s.match(new RegExp('^(各?(?:大さじ|小さじ|カップ)?)\\s*(' + num + '(?:〜' + num + ')?)(.*)$'));
  // 「大さじ1と小さじ2」のように2つの単位が続くものは、計算せずそのまま出す
  if (m && !/^と(大さじ|小さじ)/.test(m[3])) return { a: m[1], q: m[2], b: m[3].trim() };
  return { a: s, q: '', b: '' }; // 「少々」「適量」など数字のないもの
}
// 材料1行を { n, a, q, b } にする
function parseMaterialLine(line) {
  const amountStart = '(?:各\\s*)?(?:大さじ|小さじ|カップ|少々|適量|適宜|ひとつまみ|たっぷり|お好みで|[0-9０-９])';
  let m = line.match(new RegExp('^(.+?)[\\s　]+(' + amountStart + '.*)$'));
  if (!m) m = line.match(new RegExp('^(.*?[^0-9０-９\\s　])(' + amountStart + '.*)$')); // 「キャベツ1/4個」のように続いているとき
  if (!m) return { n: line, a: '', q: '', b: '' };
  return Object.assign({ n: m[1].trim() }, splitAmount(m[2]));
}
function parseMaterials(text) {
  const ings = [];
  let group = '';
  String(text || '').split('\n').forEach((raw) => {
    const line = raw.trim().replace(/^[・\-*＊]\s*/, '');
    if (!line) return;
    const g = line.match(GROUP_LINE);
    if (g && /^[【［\[〈＜<■◆●]/.test(line)) { group = g[1]; return; }
    const ing = parseMaterialLine(line);
    ing.g = group;
    ings.push(ing);
  });
  return ings;
}
function materialsToText(ings) {
  const lines = [];
  let group = '';
  (ings || []).forEach((ing) => {
    if ((ing.g || '') !== group) { group = ing.g || ''; if (group) lines.push('【' + group + '】'); }
    const amount = (ing.a || '') + (ing.q || '') + (ing.b || '');
    lines.push(amount ? ing.n + ' ' + amount : ing.n);
  });
  return lines.join('\n');
}
// 作り方：1行に1手順。行頭の「1.」「①」「手順1」などの番号は取る
function parseSteps(text) {
  return String(text || '').split('\n')
    .map((s) => s.trim().replace(/^(?:手順\s*)?(?:\d+|[①-⑳])\s*[.．、:：)）]?\s*/, '').trim())
    .filter(Boolean);
}
// URL から出どころを決める
// URLを整える：https:// などがなければ https:// を補う。http(s) 以外（javascript: など）や形の崩れたものは空にする
function normalizeUrl(text) {
  let u = String(text || '').trim();
  if (!u) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u) || /^[^:/]+\.[^:/]+:\d/.test(u)) u = 'https://' + u.replace(/^\/+/, '');
  if (!/^https?:\/\//i.test(u)) return '';
  try { return new URL(u).hostname.includes('.') ? u : ''; } catch (e) { return ''; }
}
function sourceOf(url) {
  if (!url) return '自作';
  if (/youtu\.?be/i.test(url)) return 'YouTube';
  if (/instagram\.com/i.test(url)) return 'Instagram';
  return 'Web';
}

/* ---------------------------------------------------------
   フォームの中身を読む・入れる
   --------------------------------------------------------- */
const REG_FIELDS = ['r-url', 'r-all', 'r-name', 'r-ill', 'r-sv', 'r-time', 'r-buy', 'r-mat', 'r-steps', 'r-memo'];
function readForm() {
  const d = { kind: reg.kind, sys: reg.sys, ings: reg.ings.slice() };
  REG_FIELDS.forEach((id) => { d[id] = $(id).value; });
  return d;
}
function writeForm(d) {
  REG_FIELDS.forEach((id) => { $(id).value = d[id] === undefined ? '' : d[id]; });
  if (!$('r-sv').value) $('r-sv').value = '2';
  reg.kind = KINDS.includes(d.kind) ? d.kind : '主菜';
  reg.sys = SYSTEMS.includes(d.sys) ? d.sys : '';
  reg.ings = Array.isArray(d.ings) ? d.ings.slice() : [];
}
function emptyForm() {
  return { kind: '主菜', sys: '', ings: [], 'r-sv': '2' };
}
function formFromRecipe(r) {
  return {
    kind: r.kind, sys: r.sys || '', ings: (r.main || []).slice(),
    'r-url': r.url || '', 'r-all': '', 'r-name': r.name, 'r-ill': r.ill ? String(r.ill) : '',
    'r-sv': String(r.sv || 2), 'r-time': r.time ? String(r.time) : '',
    'r-buy': (r.buy || []).join('、'), 'r-mat': materialsToText(r.ings),
    'r-steps': (r.steps || []).join('\n'), 'r-memo': r.memo || '',
  };
}
// 何も入っていないか（人数2・種類「主菜」は初期値なので空とみなす）
function isFormEmpty(d) {
  const blank = REG_FIELDS.every((id) => !String(d[id] || '').trim() || (id === 'r-sv' && d[id] === '2'));
  return blank && !d.sys && !d.ings.length && d.kind === '主菜';
}

// 書きかけ（新しく登録するときだけ）。入力のたびに残す
function saveDraft() {
  if (reg.editingId || view.current !== 'register') return;
  const d = readForm();
  if (isFormEmpty(d)) store.remove('draft');
  else store.set('draft', d);
}

/* ---------------------------------------------------------
   登録画面を開く（r があれば編集）
   --------------------------------------------------------- */
function openRegister(r) {
  prepareRegister(r || null);
  go('register');
}
function prepareRegister(r) {
  reg.editingId = r ? r.id : null;
  reg.ready = true;
  reg.pickCat = '肉';
  $('h-register').textContent = r ? 'レシピを編集' : 'レシピを登録';
  $('reg-close').setAttribute('aria-label', r ? '編集をやめる' : '登録をやめる');
  clearErrors();
  $('r-msg').textContent = '';
  reg.auto = new Set();
  reg.unknown = [];
  reg.season = [];
  reg.undo = null;
  $('r-undo').hidden = true;
  $('r-ings-panel').hidden = true;
  $('r-ings-open').setAttribute('aria-expanded', 'false');
  writeForm(r ? formFromRecipe(r) : emptyForm());
  reg.initial = JSON.stringify(readForm());

  // 新しく登録するとき：書きかけがあれば続きから
  const draft = r ? null : store.get('draft', null);
  if (draft && typeof draft === 'object' && !Array.isArray(draft)) {
    writeForm(Object.assign(emptyForm(), draft));
    const msg = $('r-msg');
    msg.textContent = '書きかけの内容を戻しました。';
    const discard = el('button', 'link', '消して最初から');
    discard.type = 'button';
    discard.addEventListener('click', () => {
      store.remove('draft');
      writeForm(emptyForm());
      drawRegister();
      $('r-msg').textContent = '書きかけを消しました';
      $('r-name').focus();
    });
    msg.appendChild(discard);
  }
}

function drawRegister() {
  // 種類・系統の切り替え
  renderSegment($('r-kind'), KINDS, reg.kind, (k) => { reg.kind = k; reg.auto.delete('kind'); drawRegister(); saveDraft(); });
  renderSegment($('r-sys'), SYSTEMS, reg.sys, (s) => { reg.sys = s; reg.auto.delete('sys'); showError('e-sys', null, false); drawRegister(); saveDraft(); });
  // 自動で入れた項目に「自動」の印（自分で選び直すと消える）
  document.querySelectorAll('#reg-form [data-auto]').forEach((tag) => { tag.hidden = !reg.auto.has(tag.dataset.auto); });
  drawSuggestions();
  // 系統は「和」と出し、読み上げでは「和食」と読む
  $('r-sys').querySelectorAll('button').forEach((b) => { if (SYSTEM_LABELS[b.textContent]) b.setAttribute('aria-label', SYSTEM_LABELS[b.textContent]); });

  // イラストの見本
  const ill = ILLUSTRATIONS.find((x) => String(x.no) === $('r-ill').value);
  $('r-ill-img').hidden = !ill;
  if (ill) $('r-ill-img').src = 'img/dishes/' + ill.file;

  // 選んだ主な食材（押すと外す）
  const chosen = $('r-ings');
  chosen.innerHTML = '';
  reg.ings.forEach((name) => {
    const b = el('button', 'chip small');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'true');
    b.appendChild(el('span', 'check', '✓'));
    b.firstChild.setAttribute('aria-hidden', 'true');
    b.appendChild(document.createTextNode(name));
    b.setAttribute('aria-label', name + '（選択中。押すと外します）');
    b.addEventListener('click', () => { toggleRegIng(name); });
    chosen.appendChild(b);
  });
  if (!reg.ings.length) chosen.appendChild(el('span', 'muted', 'まだ選んでいません'));

  // 「＋ 食材を選ぶ」の中身（カテゴリごとの食材ボタン）
  if (!$('r-ings-panel').hidden) {
    renderSegment($('r-ings-cat'), CATEGORIES, reg.pickCat, (c) => { reg.pickCat = c; drawRegister(); });
    const all = $('r-ings-all');
    all.innerHTML = '';
    getAllIngredients().filter((x) => x.cat === reg.pickCat).forEach((x) => {
      const b = el('button', 'chip small');
      b.type = 'button';
      const on = reg.ings.includes(x.name);
      b.setAttribute('aria-pressed', String(on));
      const check = el('span', 'check', '✓');
      check.setAttribute('aria-hidden', 'true');
      b.appendChild(check);
      b.appendChild(document.createTextNode(x.name));
      b.addEventListener('click', () => { toggleRegIng(x.name); });
      all.appendChild(b);
    });
  }

  setDock('');
  const save = el('button', 'btn', '保存する');
  save.type = 'button';
  save.addEventListener('click', saveRecipe);
  $('dock-action').appendChild(save);
}
RENDERERS.register = () => {
  if (!reg.ready) prepareRegister(null); // 「＋ 登録」などから直接来たときは新しく登録
  reg.ready = false;
  drawRegister();
};

function toggleRegIng(name) {
  reg.ings = reg.ings.includes(name) ? reg.ings.filter((x) => x !== name) : reg.ings.concat(name);
  reg.auto.delete('ings');
  if (reg.ings.length) showError('e-ings', null, false);
  drawRegister();
  saveDraft();
}

/* ---------------------------------------------------------
   入力のチェック
   --------------------------------------------------------- */
function showError(errId, inputId, on) {
  $(errId).classList.toggle('on', on);
  if (inputId) {
    if (on) $(inputId).setAttribute('aria-invalid', 'true');
    else $(inputId).removeAttribute('aria-invalid');
  }
}
function clearErrors() {
  [['e-url', 'r-url'], ['e-name', 'r-name'], ['e-ill', 'r-ill'], ['e-sys', null], ['e-time', 'r-time'], ['e-ings', null]].forEach(([e, i]) => showError(e, i, false));
}
// 時間：空ならOK。入っていれば1以上の整数（全角の数字も受け付ける）
function readTime() {
  const s = $('r-time').value.normalize('NFKC').trim();
  if (!s) return { ok: true, value: null };
  return /^\d+$/.test(s) && Number(s) >= 1 ? { ok: true, value: Number(s) } : { ok: false, value: null };
}
// まちがいを赤い文で出し、最初のまちがいの欄へ移る。問題なければ true
function validateRecipe() {
  const checks = [
    ['e-url', 'r-url', !!$('r-url').value.trim() && !normalizeUrl($('r-url').value), $('r-url')],
    ['e-name', 'r-name', !$('r-name').value.trim(), $('r-name')],
    ['e-ill', 'r-ill', !$('r-ill').value, $('r-ill')],
    ['e-sys', null, !reg.sys, $('r-sys')],
    ['e-time', 'r-time', !readTime().ok, $('r-time')],
    ['e-ings', null, !reg.ings.length && reg.kind !== 'その他', $('r-ings')], // ソース・たれ（その他）は0個でもよい
  ];
  let first = null;
  checks.forEach(([errId, inputId, bad, target]) => {
    showError(errId, inputId, bad);
    if (bad && !first) first = target;
  });
  if (first) {
    first.scrollIntoView({ block: 'center' });
    first.focus({ preventScroll: true });
    return false;
  }
  return true;
}
// 入力し直したら、その欄のエラーを消す
$('r-name').addEventListener('input', () => { if ($('r-name').value.trim()) showError('e-name', 'r-name', false); if (reg.auto.delete('name')) drawRegister(); });
$('r-url').addEventListener('input', () => { if (!$('r-url').value.trim() || normalizeUrl($('r-url').value)) showError('e-url', 'r-url', false); });
$('r-time').addEventListener('input', () => { if (readTime().ok) showError('e-time', 'r-time', false); });
$('r-ill').addEventListener('change', () => { if ($('r-ill').value) showError('e-ill', 'r-ill', false); reg.auto.delete('ill'); drawRegister(); });

/* ---------------------------------------------------------
   保存する
   --------------------------------------------------------- */
async function saveRecipe() {
  if (!validateRecipe()) return;
  const name = $('r-name').value.trim();
  const url = normalizeUrl($('r-url').value);
  $('r-url').value = url; // 補った https:// を欄にも反映

  // 新しく登録するとき：同じ料理名か同じURLのレシピがあれば、保存する前に知らせる
  if (!reg.editingId) {
    const same = getAllRecipes().find((x) => normalizeWord(x.name) === normalizeWord(name) || (url && x.url === url));
    if (same) {
      const sameUrl = url && same.url === url;
      const ok = await confirmDialog({
        title: '同じレシピがすでにあります',
        text: '「' + same.name + '」がレシピ帳に登録されています' + (sameUrl ? '（同じURL）' : '') + '。それでも保存しますか？',
        okLabel: '保存する',
      });
      if (!ok) return;
    }
  }

  const data = {
    name,
    kind: reg.kind,
    sys: reg.sys,
    ill: Number($('r-ill').value),
    time: readTime().value,
    sv: Number($('r-sv').value) || 2,
    main: reg.ings.slice(),
    buy: $('r-buy').value.split(/[、,，\s　]+/).map((x) => x.trim()).filter(Boolean),
    ings: parseMaterials($('r-mat').value),
    steps: parseSteps($('r-steps').value),
    url: url || '',
    src: sourceOf(url),
    memo: $('r-memo').value.trim(),
  };

  const mine = getMyRecipes();
  let id;
  if (reg.editingId) {
    id = reg.editingId;
    const old = findRecipe(id) || {};
    const updated = Object.assign({}, old, data, { id });
    if (!data.time) delete updated.time;
    const i = mine.findIndex((x) => x.id === id);
    if (i >= 0) mine[i] = updated;
    else mine.push(updated); // 同梱レシピを直したとき：自分のレシピとして保存して
    if (BUNDLED_RECIPES.some((x) => x.id === id)) { // 元の同梱レシピは隠す
      const hidden = getHiddenIds();
      if (!hidden.includes(id)) store.set('hiddenBundled', hidden.concat(id));
    }
  } else {
    id = 'm' + Date.now().toString(36);
    const created = Object.assign({ id }, data);
    if (!data.time) delete created.time;
    mine.push(created);
  }
  if (!store.set('myRecipes', mine)) {
    showToast('保存できませんでした。ブラウザの空き容量を確かめてください', { ms: 8000 });
    return;
  }

  const wasNew = !reg.editingId;
  store.remove('draft'); // 保存したら書きかけは消す
  reg.initial = JSON.stringify(readForm());
  view.detailId = id;
  if (wasNew) {
    // 新しく登録したら詳細へ（戻るで登録画面に戻らないようにする）
    go('detail');
    view.history = view.history.filter((s) => s !== 'register');
    // レシピはこの端末の中だけにあるので、書き出しを勧める
    const unbacked = (Number(store.get('unbacked', 0)) || 0) + 1;
    store.set('unbacked', unbacked);
    showToast('保存しました。レシピはこの端末の中だけにあります。消えたときに備えて、書き出しておきましょう（未バックアップ' + unbacked + '件）', {
      actions: [
        { label: 'あとで', onClick: () => {} },
        { label: '書き出す', solid: true, onClick: exportBackup },
      ],
    });
  } else {
    goBack(); // 編集は、開いていた詳細に戻る
    showToast('保存しました');
  }
}

/* ---------------------------------------------------------
   ×で閉じる（変えたところがあれば確認）
   --------------------------------------------------------- */
$('reg-close').addEventListener('click', async () => {
  const changed = JSON.stringify(readForm()) !== reg.initial;
  if (changed) {
    const ok = await confirmDialog({
      title: '変更を保存せずに閉じますか？',
      text: reg.editingId ? '変更した内容は消えます。' : '入力した内容は消えます。',
      okLabel: '閉じる',
      danger: true,
    });
    if (!ok) return;
    if (!reg.editingId) store.remove('draft');
  }
  goBack();
});

// 入力のたびに書きかけを残す
$('reg-form').addEventListener('input', saveDraft);
$('reg-form').addEventListener('submit', (e) => e.preventDefault()); // Enterで画面が読み込み直されないように
// 「＋ 食材を選ぶ」を開く・閉じる
$('r-ings-open').addEventListener('click', () => {
  const panel = $('r-ings-panel');
  panel.hidden = !panel.hidden;
  $('r-ings-open').setAttribute('aria-expanded', String(!panel.hidden));
  $('r-ings-open').textContent = panel.hidden ? '＋ 食材を選ぶ' : '食材の一覧を閉じる';
  drawRegister();
});

// 選択肢を入れる（イラスト26種類・人数1〜10）
(function fillRegisterOptions() {
  const ill = $('r-ill');
  ill.appendChild(new Option('選んでください', ''));
  ILLUSTRATIONS.forEach((x) => ill.appendChild(new Option(x.name, String(x.no))));
  for (let n = 1; n <= 10; n += 1) $('r-sv').appendChild(new Option(String(n), String(n)));
})();

/* ---------------------------------------------------------
   詳細の「…」メニュー：編集する・削除する
   --------------------------------------------------------- */
$('m-edit').addEventListener('click', () => {
  closeMenu();
  const r = findRecipe(view.detailId);
  if (r) openRegister(r);
});
$('m-del').addEventListener('click', async () => {
  closeMenu();
  const r = findRecipe(view.detailId);
  if (!r) return;
  const ok = await confirmDialog({
    title: '「' + r.name + '」を削除しますか？',
    text: '元に戻せません。今日の献立からも外れます。これまでの献立には料理名だけ残ります。',
    okLabel: '削除する',
    danger: true,
  });
  if (!ok) return;
  store.set('myRecipes', getMyRecipes().filter((x) => x.id !== r.id));
  if (BUNDLED_RECIPES.some((x) => x.id === r.id)) {
    const hidden = getHiddenIds();
    if (!hidden.includes(r.id)) store.set('hiddenBundled', hidden.concat(r.id));
  }
  if (isInToday(r.id)) removeFromToday(r.id);
  const sv = store.get('servings', {}) || {};
  if (sv[r.id]) { delete sv[r.id]; store.set('servings', sv); }
  goBack();
  showToast('削除しました');
});

/* =========================================================
   ステップ7：登録の自動入力
   「説明文やレシピの文章を丸ごと貼り付け」→「下の欄に自動で入れる」で、
   料理名・材料・作り方・人数・時間・メモ・主な食材を入れ、種類・イラスト・系統は料理名から推測する。
   自動で入れた項目には「自動」の印（自分で選び直すと消える）。「自動で入れる前に戻す」で戻せる。
   材料にあって食材ボタンにない食材、常備にない（オフの）調味料は、追加・買い足しを提案する。
   ========================================================= */

/* ---------------------------------------------------------
   材料・作り方を整える（手で貼ったときも、欄から離れたら同じように整える）
   --------------------------------------------------------- */
// 材料を「1行に1つ」に：読点・カンマで区切る（（ ）の中は区切らない）。行頭の記号を取り、「……」などの点線はスペースに
function tidyMaterials(text) {
  const out = [];
  String(text || '').split('\n').forEach((line) => {
    // 1行を読点・カンマで区切る（（ ）の中は区切らない）
    const parts = [];
    let buf = '';
    let depth = 0;
    for (const ch of line) {
      if ('（(【['.includes(ch)) depth += 1;
      if ('）)】]'.includes(ch)) depth = Math.max(0, depth - 1);
      if (depth === 0 && '、，,／'.includes(ch)) { parts.push(buf); buf = ''; } else buf += ch;
    }
    parts.push(buf);
    const items = parts
      .map((l) => l.replace(/^[\s・●○■□◆◇★☆\-–—*＊]+/, '').replace(/[…‥]+|\.{3,}|・{2,}/g, ' ').replace(/[ 　]+/g, ' ').trim())
      .filter(Boolean);
    // 「塩、こしょう 各少々」：最後の「各◯◯」を、分量のない前の材料にも付ける
    const each = items.length > 1 ? items[items.length - 1].match(/^(.*?)\s*各\s*(.+)$/) : null;
    if (each) {
      items[items.length - 1] = each[1] + ' ' + each[2];
      for (let i = 0; i < items.length - 1; i += 1) if (!RX_QTY.test(items[i])) items[i] += ' ' + each[2];
    }
    items.forEach((l) => out.push(l));
  });
  return out.join('\n');
}
// 作り方を「1行に1手順」に
// ・①や「1.」「2)」などの番号が2つ以上あるとき：番号の位置で区切り、番号のない途中の改行は前の手順につなげる
// ・番号がないとき：もとの改行のまま
// 「②に①を加える」のように文中で前の手順を指す番号（あとに「の・を・に…」が続くもの）は区切らず、①は「1」に直す
const STEP_MARK = /(?:^|(?<=[\n\s。．！!]))\s*(?:[①-⑳]|\d{1,2}[.．)）](?!\d))(?![のをにとがへでやも、，,])\s*/g;
function tidySteps(text) {
  const t = String(text || '');
  const marks = t.match(STEP_MARK) || [];
  if (marks.length >= 2) {
    return t.split(STEP_MARK)
      .map((l) => l.replace(/\s*\n\s*/g, '').replace(/^[\s・●■\-*]+/, '').trim())
      .filter(Boolean)
      .map((l) => l.replace(/[①-⑳]/g, (c) => String(c.charCodeAt(0) - 0x2460 + 1)))
      .join('\n');
  }
  return t.split('\n')
    .map((l) => l.replace(/^[\s・●■\-*]+/, '').replace(/^(?:[①-⑳]|\d{1,2}[.．)）](?!\d))\s*/, '').trim())
    .filter(Boolean).join('\n');
}
$('r-mat').addEventListener('blur', () => { $('r-mat').value = tidyMaterials($('r-mat').value); saveDraft(); });
$('r-steps').addEventListener('blur', () => { $('r-steps').value = tidySteps($('r-steps').value); saveDraft(); });

/* ---------------------------------------------------------
   料理名から、イラスト・種類・系統を推測する
   上にあるものから当てはめる（「煮卵」を煮物に、「玉ねぎステーキ」を卵料理にしないよう、細かい言葉を先に）
   --------------------------------------------------------- */
const GUESS = [
  ['煮卵', 10, '副菜', '和'], ['味玉', 10, '副菜', '和'], ['ステーキ', 1, '主菜', '洋'], ['焼きそば', 22, 'ご飯・麺', '中'],
  ['焼きうどん', 21, 'ご飯・麺', '和'], ['焼き飯', 19, 'ご飯・麺', '中'],
  ['味噌汁', 14, '汁物', '和'], ['豚汁', 14, '汁物', '和'], ['中華スープ', 15, '汁物', '中'], ['スープ', 16, '汁物', '洋'],
  ['丼', 17, 'ご飯・麺', '和'], ['カレー', 18, 'ご飯・麺', '洋'], ['チャーハン', 19, 'ご飯・麺', '中'], ['オムライス', 19, 'ご飯・麺', '洋'],
  ['パスタ', 20, 'ご飯・麺', '洋'], ['うどん', 21, 'ご飯・麺', '和'], ['ラーメン', 22, 'ご飯・麺', '中'],
  ['鍋', 8, '主菜', '和'], ['煮込み', 7, '主菜', '洋'], ['シチュー', 7, '主菜', '洋'], ['煮', 6, '主菜', '和'],
  ['唐揚げ', 9, '主菜', '和'], ['フライ', 9, '主菜', '洋'], ['天ぷら', 9, '副菜', '和'], ['カツ', 9, '主菜', '和'],
  ['餃子', 3, '主菜', '中'], ['チヂミ', 3, '主菜', '韓'], ['お好み焼き', 3, '主菜', '和'],
  ['グラタン', 11, '主菜', '洋'], ['サラダ', 12, '副菜', '洋'], ['マリネ', 12, '副菜', '洋'],
  ['ナムル', 13, '副菜', '韓'], ['和え', 13, '副菜', '和'], ['おひたし', 13, '副菜', '和'], ['漬け', 13, '副菜', '和'],
  ['卵焼き', 10, '副菜', '和'], ['オムレツ', 10, '副菜', '洋'], ['ニラ玉', 10, '副菜', '中'], ['かに玉', 10, '主菜', '中'], ['玉子', 10, '副菜', '和'],
  ['麻婆', 4, '主菜', '中'], ['回鍋肉', 4, '主菜', '中'], ['キムチ', 4, '主菜', '韓'], ['炒め', 4, '主菜', '和'],
  ['ムニエル', 2, '主菜', '洋'], ['塩焼き', 2, '主菜', '和'], ['ハンバーグ', 1, '主菜', '洋'], ['焼き', 1, '主菜', '和'],
  ['ソース', 23, 'その他', 'なし'], ['たれ', 23, 'その他', 'なし'],
];

/* ---------------------------------------------------------
   材料の文章から「主な食材」を見つける
   食材ボタンの名前と別名（data.js の words）を、長い言葉から先に探す。見つけた部分は消して二重取りを防ぐ
   （「トマト缶」を「トマト」と、「玉ねぎ」の「ねぎ」を「長ねぎ」と拾わない）
   --------------------------------------------------------- */
function findIngredients(text) {
  const list = [];
  getAllIngredients().forEach((ing) => {
    list.push([normalizeWord(ing.name), ing.name]);
    (ing.words || []).forEach((w) => list.push([normalizeWord(w), ing.name]));
  });
  list.sort((a, b) => b[0].length - a[0].length);
  let rest = normalizeWord(text);
  const found = [];
  list.forEach(([w, name]) => {
    if (w && rest.includes(w)) {
      if (!found.includes(name)) found.push(name);
      rest = rest.split(w).join('／');
    }
  });
  return found;
}

// 調味料など「主な食材」にしない言葉（名前がこの言葉で終わるもの。「油揚げ」「塩鮭」は食材のまま）
const NOT_MAIN = ['しお', 'さとう', '糖', '調味料', 'の素', 'たれ', 'だれ', 'ドレッシング', 'つゆ', 'ペースト', '塩', 'こしょう', '胡椒', 'コショウ', '醤油', 'しょうゆ', '酒', 'みりん', '砂糖', '酢', '油', 'オイル', 'ごま', '片栗粉', '小麦粉', '薄力粉', 'パン粉', '水', 'お湯', '湯', 'だし', '出汁', '顆粒', '鶏ガラ', 'コンソメ', 'バター', 'マヨネーズ', 'ケチャップ', 'ソース', '味噌', 'みそ', 'にんにく', 'ニンニク', '生姜', 'しょうが', 'ショウガ', 'チューブ', '豆板醤', 'コチュジャン', 'オイスター', 'ポン酢', 'めんつゆ', '白だし', 'はちみつ', '蜂蜜', 'レモン汁', '鷹の爪', '唐辛子', 'ラー油', 'ごま油', '粉チーズ', 'ローリエ', 'ブラックペッパー', '七味', '一味', 'わさび', 'からし', '柚子胡椒', '焼肉のたれ', 'ナンプラー', '甜麺醤', 'テンメンジャン', 'カレー粉', 'ワイン', 'バルサミコ', 'ウスターソース', 'XO醤', '酒粕', 'ガラムマサラ', 'クミン', 'パプリカパウダー', 'ナツメグ', '山椒', 'ゆずこしょう', '中華だし', 'スープの素', 'ルー', '片栗', 'お好み', '飾り', 'トッピング'];
const isSeasoningName = (n) => NOT_MAIN.some((w) => normalizeWord(n).endsWith(normalizeWord(w)));
// 提案に出さないもの（水・お湯・飾りなど）
const NOT_SUGGEST = ['水', 'お湯', '湯', '飾り', 'トッピング', 'お好み'];

/* ---------------------------------------------------------
   常備の調味料（設定の画面はステップ8。ここでは提案から「常備に追加・オンにする」ために使う）
   保存の形：stock … [{ name, on, custom? }]（custom は自分で足したもの）。保存がなければ data.js の初期値
   --------------------------------------------------------- */
function getStockList() {
  const saved = store.get('stock', null);
  const list = Array.isArray(saved) ? saved.filter((s) => s && s.name) : [];
  // 保存にない基本の調味料（はじめて開いたとき・アプリの更新で増えたとき）は、data.js の順番の位置に足す
  SEASONINGS.forEach((base, i) => {
    const names = [base.name].concat(base.words).map(normalizeWord);
    if (list.some((s) => s.name === base.name || (s.custom && names.includes(normalizeWord(s.name))))) return;
    const prev = i ? list.findIndex((s) => s.name === SEASONINGS[i - 1].name) : -1;
    list.splice(i && prev < 0 ? list.length : prev + 1, 0, { name: base.name, on: base.on });
  });
  // 別名（words）は data.js から足す（保存には入れない）
  return list.map((s) => {
    const base = SEASONINGS.find((x) => x.name === s.name);
    return { name: s.name, on: !!s.on, custom: !!s.custom, words: base ? base.words : [] };
  });
}
function saveStockList(list) {
  store.set('stock', list.map((s) => (s.custom ? { name: s.name, on: s.on, custom: true } : { name: s.name, on: s.on })));
}
// 常備の調味料にあるか：名前・別名が同じか、2文字以上の名前・別名で終わるもの（きび砂糖→砂糖）
function findInStock(n) {
  const key = normalizeWord(n);
  return getStockList().find((st) => [st.name].concat(st.words).some((w) => {
    const k = normalizeWord(w);
    return k === key || (k.length >= 2 && key.endsWith(k));
  })) || null;
}

/* ---------------------------------------------------------
   貼り付けた文章を1行ずつ見分けるためのルール
   --------------------------------------------------------- */
const RX_MAT_HEAD = /^[\s【［\[〈＜<《「『(（▼▽■□◆◇●○★☆◎◉・\-–—=＝~〜]*(材料|ざいりょう|用意するもの|Ingredients?)/i;
const RX_STEP_HEAD = /^[\s【［\[〈＜<《「『(（▼▽■□◆◇●○★☆◎◉・\-–—=＝~〜]*(作り方|つくりかた|手順|調理方法|レシピ|How\s*to)/i;
// 分量らしい言葉（材料の行を見分ける）
const RX_QTY = /(\d+(\.\d+)?\s*(g|ｇ|kg|ml|mL|cc|㏄|個|本|枚|切れ|尾|片|かけ|丁|袋|パック|房|株|束|玉|合|杯|カップ|缶|cm)|大さじ|小さじ|少々|適量|適宜|ひとつまみ|お好みで|各|\d+\/\d+|[½¼⅓])/;
// 手順の頭の番号
const RX_STEP_NO = /^(\s*)([①-⑳]|\d{1,2}[.．)）](?!\d)|STEP\s*\d+|ステップ\s*\d+)/i;
// 読まない行（ハッシュタグ、URL、SNSの決まり文句）
const RX_SKIP = /^[#＃]|https?:\/\/|保存して|フォロー|いいね|コメント|プロフィール|ハイライト|DM|@\w/;
// 見出しかどうか：記号・かっこ・「（2人分）」などを取り除いたあと、見出しの言葉だけが残る行
const headWord = (l) => l.replace(/[\s【】［］\[\]〈〉＜＞<>《》「」『』()（）▼▽■□◆◇●○★☆◎◉・\-–—=＝~〜:：]/g, '').replace(/\d+[~〜-]?\d*人(分|前)|\d+分/g, '');
const isHeadLine = (l) => /^(材料|ざいりょう|用意するもの|Ingredients?|作り方|つくりかた|手順|調理方法|レシピ|Howto)$/i.test(headWord(l));
const isMaterialLine = (l) => l.length <= 32 && RX_QTY.test(l) && !/[。！!]$/.test(l) && !RX_STEP_NO.test(l) && !/を|(る|た|す|て|ます|ください)$/.test(l);
// 材料の1行から「食材名」だけを取り出す（分量の前まで）
const materialName = (l) => l.split(/[\s　…:：]|(?=\d)|(?=大さじ|小さじ|少々|適量|適宜|各|ひとつまみ|お好みで|1\/|½)/)[0].replace(/[（(].*$/, '').trim();

/* ---------------------------------------------------------
   「下の欄に自動で入れる」
   --------------------------------------------------------- */
$('r-split').addEventListener('click', async () => {
  if (!$('r-all').value.trim()) {
    $('r-msg').textContent = '説明文を貼り付けてから押してください';
    $('r-all').focus();
    return;
  }
  // すでに入力があるときは、置き換える前に確認する
  if ($('r-name').value.trim() || $('r-mat').value.trim() || $('r-steps').value.trim()) {
    const ok = await confirmDialog({
      title: '入力済みの内容を置き換えますか？',
      text: '料理名・材料・作り方などが、貼り付けた文章の内容に置き換わります。あとで「自動で入れる前に戻す」で戻せます。',
      okLabel: '置き換える',
    });
    if (!ok) return;
  }
  autoFill();
});

function autoFill() {
  const text = $('r-all').value.trim();
  // 元に戻すための控えを取ってから、自動で入る欄を空にする
  reg.undo = readForm();
  ['r-name', 'r-time', 'r-mat', 'r-steps', 'r-memo', 'r-ill'].forEach((id) => { $(id).value = ''; });
  reg.sys = '';
  reg.ings = [];
  reg.auto = new Set();
  const filled = [];
  const guessed = [];
  const notes = [];
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !RX_SKIP.test(l));

  // 1. 1行ずつ「見出し／材料／作り方／そのほか」に振り分ける
  //    見出しがあれば見出しに従い、なければ「分量がある短い行＝材料」「番号つきの行とその続き＝作り方」
  const mat = [];
  const steps = [];
  const other = [];
  let zone = '';
  lines.forEach((l) => {
    if (isHeadLine(l) && RX_MAT_HEAD.test(l)) { zone = 'mat'; return; }
    if (isHeadLine(l) && RX_STEP_HEAD.test(l)) { zone = 'step'; return; }
    if (zone === 'step' || RX_STEP_NO.test(l)) { zone = 'step'; steps.push(l); return; }
    if (zone === 'mat' || isMaterialLine(l)) {
      // 材料のあとに来た文の形の行（「水を加える」など）は作り方
      if (zone === 'mat' && !isMaterialLine(l) && /を|(る|た|す|て|ます|ください)[。！!]?$/.test(l)) { zone = 'step'; steps.push(l); return; }
      if (zone === 'mat' && !isMaterialLine(l) && l.length > 32) { other.push(l); return; }
      mat.push(l);
      zone = 'mat';
      return;
    }
    other.push(l);
  });
  const matText = tidyMaterials(mat.join('\n'));
  if (mat.length) { $('r-mat').value = matText; filled.push('材料'); } else notes.push('材料が見つからなかったので入力してください');

  // 2. 料理名：材料・作り方より前にある「料理名らしい行」（短い・文の形でない・分量や番号を含まない）
  const cand = other.find((l) => l.length >= 2 && l.length <= 24 && !/[。！!？?、]/.test(l) && !/材料|作り方/.test(l) && !RX_QTY.test(l) && !RX_STEP_NO.test(l) && lines.indexOf(l) < lines.length / 2)
    || (text.match(/([^\n。！!「」]{2,20})の(作り方|レシピ)/) || [])[1];
  if (cand) {
    $('r-name').value = cand.replace(/[【】「」『』#＃✨🍳🥢★☆♪]/g, '').replace(/の(作り方|レシピ).*$|レシピ$/, '').trim();
    filled.push('料理名');
    reg.auto.add('name');
  } else {
    notes.push('料理名が見つからなかったので入力してください');
  }
  const name = $('r-name').value;

  // 作り方：番号や見出しがなければ、材料以外の文（料理名にした行はのぞく）を入れる
  if (steps.length) {
    $('r-steps').value = tidySteps(steps.join('\n'));
    filled.push('作り方');
  } else if (other.length) {
    $('r-steps').value = tidySteps(other.filter((l) => !name || !l.includes(name)).join('\n'));
    filled.push('作り方（材料以外の文）');
    notes.push('作り方の目印がないため、材料以外の文を「作り方」に入れました');
  }
  // 料理名にした行と、材料・作り方以外の文はメモへ
  const memoLines = steps.length ? other.filter((l) => !name || !l.includes(name)) : [];
  if (memoLines.length) { $('r-memo').value = memoLines.join('\n'); filled.push('メモ（そのほかの文）'); }

  // 3. 人数（「2人分」「2人前」）と時間（「調理時間15分」など）。手順の中の「5分煮る」は拾わない
  const info = lines.filter((l) => !steps.includes(l)).join('\n');
  const sv = info.match(/(\d+)\s*人(分|前)(?!\s*(あたり|当たり))/);
  if (sv && Number(sv[1]) >= 1 && Number(sv[1]) <= 10) { $('r-sv').value = sv[1]; filled.push('人数'); }
  const tm = info.match(/(?:調理時間|所要時間|作業時間|時間|目安)\s*[:：]?\s*約?\s*(\d+)\s*分/);
  if (tm) { $('r-time').value = tm[1]; filled.push('時間'); }

  // 4. 主な食材：材料の行（調味料の行はのぞく）から、食材ボタンの名前と別名を探す
  const matLines = matText ? matText.split('\n') : [];
  const source = mat.length ? matLines.filter((l) => !isSeasoningName(materialName(l))).join('\n') : text;
  reg.ings = findIngredients(source);
  if (reg.ings.length) { filled.push('主な食材'); reg.auto.add('ings'); } else notes.push('主な食材が見つからなかったので選んでください');

  // 5. 提案：ボタンにない食材（調味料はのぞく）、常備にない・オフの調味料
  const names = [...new Set(matLines.map(materialName))]
    .filter((n) => n && !/^[A-ZＡ-Ｚa-z★☆●○◎※]/.test(n) && !NOT_SUGGEST.some((w) => n === w || n.startsWith(w)));
  reg.season = [];
  names.filter((n) => n.length <= 14 && isSeasoningName(n)).forEach((n) => {
    const hit = findInStock(n);
    if (!hit) reg.season.push({ name: n, state: 'none' });
    else if (!hit.on && !reg.season.some((x) => x.name === hit.name)) reg.season.push({ name: hit.name, state: 'off' });
  });
  reg.unknown = names.filter((n) => n.length <= 12 && !isSeasoningName(n) && !findIngredients(n).length && !findInStock(n));

  // 6. イラスト・種類・系統：料理名の言葉から推測（あとで確認してもらう）
  const g = GUESS.find((x) => name.includes(x[0]));
  if (g) {
    $('r-ill').value = String(g[1]);
    reg.kind = g[2];
    reg.sys = g[3];
    guessed.push('種類', 'イラスト', '系統');
    ['kind', 'ill', 'sys'].forEach((k) => reg.auto.add(k));
  }

  clearErrors();
  drawRegister();
  $('r-undo').hidden = false;
  $('r-msg').textContent = '入れた項目：' + (filled.join('・') || 'なし')
    + (guessed.length ? '。推測した項目（' + guessed.join('・') + '）は合っているか確認してください' : '')
    + (notes.length ? '。' + notes.join('。') : '');
  saveDraft();
}

// 「自動で入れる前に戻す」
$('r-undo').addEventListener('click', () => {
  if (!reg.undo) return;
  const all = $('r-all').value; // 貼り付けた文章はそのまま残す
  writeForm(reg.undo);
  $('r-all').value = all;
  reg.undo = null;
  reg.auto = new Set();
  reg.unknown = [];
  reg.season = [];
  $('r-undo').hidden = true;
  clearErrors();
  drawRegister();
  $('r-msg').textContent = '自動で入れる前の内容に戻しました';
  saveDraft();
});

/* ---------------------------------------------------------
   提案の表示（drawRegister から呼ぶ）
   --------------------------------------------------------- */
function addToBuy(n) {
  const v = $('r-buy').value.trim();
  const list = v ? v.split(/[、,，\s　]+/) : [];
  if (!list.includes(n)) $('r-buy').value = list.concat(n).join('、');
}
function drawSuggestions() {
  const box = $('r-suggest');
  box.innerHTML = '';
  const row = (label, note) => {
    const r = el('div', 'u-row');
    const name = el('span', 'u-name', label);
    if (note) name.appendChild(el('span', 'u-note', note));
    r.appendChild(name);
    return r;
  };
  const button = (cls, text, ariaLabel, onClick) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.setAttribute('aria-label', ariaLabel);
    b.addEventListener('click', onClick);
    return b;
  };

  // 食材ボタンにない材料：カテゴリを選んで食材に追加／買い足しにする
  if (reg.unknown.length) {
    const wrap = el('div', 'suggest');
    wrap.appendChild(el('p', '', '食材ボタンにない材料があります'));
    reg.unknown.forEach((n) => {
      const r = row(n);
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', n + 'のカテゴリ');
      CATEGORIES.forEach((c) => sel.appendChild(new Option(c, c, c === '野菜', c === '野菜')));
      r.appendChild(sel);
      r.appendChild(button('btn-sub', '追加', n + 'を食材に追加', () => {
        const custom = store.get('customIngredients', []);
        const list = Array.isArray(custom) ? custom : [];
        if (!list.some((c) => normalizeWord(c.name) === normalizeWord(n))) list.push({ name: n, cat: sel.value });
        store.set('customIngredients', list);
        buildWordIndex();
        reg.unknown = reg.unknown.filter((x) => x !== n);
        if (!reg.ings.includes(n)) reg.ings.push(n);
        showError('e-ings', null, false);
        drawRegister();
        $('r-msg').textContent = '「' + n + '」を' + sel.value + 'の食材に追加して、主な食材に選びました';
        saveDraft();
      }));
      r.appendChild(button('link', '買い足しにする', n + 'を買い足しにする', () => {
        addToBuy(n);
        reg.unknown = reg.unknown.filter((x) => x !== n);
        drawRegister();
        $('r-msg').textContent = '「' + n + '」を買い足し食材に入れました';
        saveDraft();
      }));
      wrap.appendChild(r);
    });
    box.appendChild(wrap);
  }

  // 常備にない調味料：常備に追加（オン）／買い足し。常備でオフ：オンにする／買い足し
  if (reg.season.length) {
    const wrap = el('div', 'suggest');
    wrap.appendChild(el('p', '', '常備の調味料にないものがあります'));
    reg.season.forEach((x) => {
      const off = x.state === 'off';
      const r = row(x.name, off ? '（常備でオフ）' : '');
      r.appendChild(button('btn-sub', off ? 'オンにする' : '常備に追加', x.name + (off ? 'を常備でオンにする' : 'を常備に追加'), () => {
        const list = getStockList();
        const hit = list.find((s) => s.name === x.name);
        if (hit) hit.on = true; else list.push({ name: x.name, on: true, custom: true, words: [] });
        saveStockList(list);
        reg.season = reg.season.filter((s) => s !== x);
        drawRegister();
        $('r-msg').textContent = '「' + x.name + '」を常備の調味料に' + (hit ? 'オンにしました' : '追加しました（オン）');
      }));
      r.appendChild(button('link', '買い足しにする', x.name + 'を買い足しにする', () => {
        addToBuy(x.name);
        reg.season = reg.season.filter((s) => s !== x);
        drawRegister();
        $('r-msg').textContent = '「' + x.name + '」を買い足し食材に入れました';
        saveDraft();
      }));
      wrap.appendChild(r);
    });
    box.appendChild(wrap);
  }
}

/* =========================================================
   ステップ8：設定（常備している調味料・食材の追加と削除）
   保存の形（ブラウザの中）：
     stock             … [{ name, on, custom? }]（初期値は data.js の SEASONINGS。custom は自分で足したもの）
     customIngredients … [{ name, cat }]（自分で足した食材。食材ボタン・検索・自動入力で使う）
   ========================================================= */
// 表記をそろえて「似た名前」を探す（同じ名前・別名が同じ・どちらかがもう一方をふくむ）
function findSimilarName(name, candidates) {
  const key = normalizeWord(name);
  if (!key) return null;
  return candidates.find((c) => [c.name].concat(c.words || []).some((w) => {
    const k = normalizeWord(w);
    return k && (k === key || k.includes(key) || key.includes(k));
  })) || null;
}

function renderSettings() {
  renderStockList();
  renderCustomList();
  renderBackupStatus();
  const cat = $('add-cat');
  if (!cat.options.length) CATEGORIES.forEach((c) => cat.appendChild(new Option(c, c, c === '野菜', c === '野菜')));
}
RENDERERS.settings = renderSettings;

/* ---------------------------------------------------------
   常備している調味料
   --------------------------------------------------------- */
function renderStockList() {
  const box = $('stock-list');
  box.innerHTML = '';
  getStockList().forEach((s, i) => {
    const row = el('div', 'switch-row');
    const left = el('span', 'st-left');
    const label = el('span', '', s.name);
    label.id = 'st-' + i;
    left.appendChild(label);
    if (s.custom) {
      const del = el('button', 'st-del', '削除');
      del.type = 'button';
      del.setAttribute('aria-label', s.name + 'を削除');
      del.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: '「' + s.name + '」を削除しますか？',
          text: '常備の調味料の一覧から外れます。',
          okLabel: '削除する',
          danger: true,
        });
        if (!ok) return;
        saveStockList(getStockList().filter((x) => x.name !== s.name));
        renderStockList();
        $('st-msg').textContent = '「' + s.name + '」を削除しました';
        $('st-name').focus();
      });
      left.appendChild(del);
    }
    row.appendChild(left);
    const sw = el('button', 'switch');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(s.on));
    sw.setAttribute('aria-labelledby', label.id);
    sw.addEventListener('click', () => {
      const list = getStockList();
      const hit = list.find((x) => x.name === s.name);
      if (!hit) return;
      hit.on = !hit.on;
      saveStockList(list);
      sw.setAttribute('aria-checked', String(hit.on));
    });
    row.appendChild(sw);
    box.appendChild(row);
  });
}

function addSeasoning() {
  const input = $('st-name');
  const name = input.value.trim();
  const msg = $('st-msg');
  if (!name) {
    input.setAttribute('aria-invalid', 'true');
    msg.textContent = '調味料の名前を入力してください';
    input.focus();
    return;
  }
  const list = getStockList();
  // 同じ名前・別名（「しょうゆ」→醤油 など）があれば追加しない
  const key = normalizeWord(name);
  const same = list.find((s) => [s.name].concat(s.words).some((w) => normalizeWord(w) === key));
  if (same) {
    input.setAttribute('aria-invalid', 'true');
    msg.textContent = same.name === name ? '「' + name + '」はすでに一覧にあります' : '「' + same.name + '」として一覧にあります';
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  list.push({ name, on: true, custom: true, words: [] });
  saveStockList(list);
  input.value = '';
  renderStockList();
  msg.textContent = '「' + name + '」を追加しました（オンにしています）';
}
$('st-add').addEventListener('click', addSeasoning);
$('st-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSeasoning(); } });
$('st-name').addEventListener('input', () => $('st-name').removeAttribute('aria-invalid'));

/* ---------------------------------------------------------
   食材の追加と削除
   --------------------------------------------------------- */
function getCustomIngredients() {
  const list = store.get('customIngredients', []);
  return Array.isArray(list) ? list.filter((c) => c && c.name && CATEGORIES.includes(c.cat)) : [];
}
function renderCustomList() {
  const box = $('custom-list');
  const list = getCustomIngredients();
  box.innerHTML = '';
  box.hidden = !list.length;
  if (!list.length) return;
  box.appendChild(el('p', 'list-title', '追加した食材'));
  list.forEach((c) => {
    const row = el('div', 'switch-row');
    const left = el('span', 'st-left');
    left.appendChild(el('span', '', c.name));
    left.appendChild(el('span', 'st-sub', c.cat));
    row.appendChild(left);
    const del = el('button', 'st-del', '削除');
    del.type = 'button';
    del.setAttribute('aria-label', c.name + 'を削除');
    del.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: '「' + c.name + '」を削除しますか？',
        text: '食材ボタンから外れます。登録したレシピは消えません。',
        okLabel: '削除する',
        danger: true,
      });
      if (!ok) return;
      store.set('customIngredients', getCustomIngredients().filter((x) => x.name !== c.name));
      pick.selected.delete(c.name); // 選んでいたら外す
      buildWordIndex();
      renderCustomList();
      $('add-msg').textContent = '「' + c.name + '」を削除しました';
      $('add-name').focus();
    });
    row.appendChild(del);
    box.appendChild(row);
  });
}

async function addIngredient() {
  const input = $('add-name');
  const name = input.value.trim();
  const cat = $('add-cat').value;
  const msg = $('add-msg');
  if (!name) {
    input.setAttribute('aria-invalid', 'true');
    msg.textContent = '食材の名前を入力してください';
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  // 表記をそろえて比べ、似た名前の食材があれば確認する（「ぱくちー」のあとの「パクチー」など）
  const same = findSimilarName(name, getAllIngredients());
  if (same) {
    const ok = await confirmDialog({
      title: '「' + same.name + '」がすでにあります。追加しますか？',
      text: '似た名前の食材が見つかりました。',
      okLabel: '追加する',
    });
    if (!ok) return;
  }
  const list = getCustomIngredients();
  list.push({ name, cat });
  store.set('customIngredients', list);
  buildWordIndex();
  input.value = '';
  renderCustomList();
  msg.textContent = '「' + name + '」を' + cat + 'に追加しました';
}
$('add-btn').addEventListener('click', addIngredient);
$('add-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addIngredient(); } });
$('add-name').addEventListener('input', () => $('add-name').removeAttribute('aria-invalid'));

/* =========================================================
   ステップ9：バックアップ（書き出し・読み込み）
   ファイルの形（JSON）：
     { app: 'nanitsukuro', version: 1, exportedAt: '2026-12-18T…', data: {
         myRecipes, hiddenBundled, servings, customIngredients, stock, today, history } }
   書きかけ（draft）は入れない。
   保存場所：書き出したファイルは、端末の「ダウンロード」（iPhoneは「ファイル」アプリ）に入る。
   ブラウザのデータを消してもファイルは残るので、読み込めば元に戻せる。
   ========================================================= */
const BACKUP_KEYS = ['myRecipes', 'hiddenBundled', 'servings', 'customIngredients', 'stock', 'today', 'history'];
const BACKUP_REMIND_DAYS = 30; // これ以上書き出していなければ知らせる

const pad2 = (n) => String(n).padStart(2, '0');
function dateText(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

/* ---------------------------------------------------------
   書き出す
   --------------------------------------------------------- */
function exportBackup() {
  const data = {};
  BACKUP_KEYS.forEach((k) => {
    const v = store.get(k, null);
    if (v !== null) data[k] = v;
  });
  const now = new Date();
  const file = { app: 'nanitsukuro', version: 1, exportedAt: now.toISOString(), data };
  try {
    const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nanitsukuro-backup-' + dateText(now) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    showToast('書き出せませんでした。もう一度お試しください', { ms: 8000 });
    return;
  }
  store.set('lastBackup', now.toISOString());
  store.set('unbacked', 0);
  showToast('バックアップを書き出しました');
  if (view.current === 'settings') {
    renderBackupStatus();
    $('bk-msg').textContent = 'ファイル名：' + 'nanitsukuro-backup-' + dateText(now) + '.json（ダウンロードに保存されます）';
  }
}
$('bk-out').addEventListener('click', exportBackup);

// 最後に書き出した日と、書き出しをすすめる知らせ
function renderBackupStatus() {
  const last = store.get('lastBackup', null);
  const d = last ? new Date(last) : null;
  const valid = d && !Number.isNaN(d.getTime());
  $('bk-last').textContent = '最後に書き出した日：' + (valid ? (d.getMonth() + 1) + '月' + d.getDate() + '日' : 'まだ書き出していません');
  const unbacked = Number(store.get('unbacked', 0)) || 0;
  const days = valid ? Math.floor((Date.now() - d.getTime()) / 86400000) : null;
  let warn = '';
  if (unbacked > 0) warn = '書き出していないレシピが' + unbacked + '件あります';
  else if (valid && days >= BACKUP_REMIND_DAYS) warn = '前に書き出してから' + days + '日たちました';
  else if (!valid && getMyRecipes().length) warn = '自分のレシピがあります。一度書き出しておきましょう';
  $('bk-warn').textContent = warn;
  $('bk-warn').hidden = !warn;
}

/* ---------------------------------------------------------
   読み込む
   --------------------------------------------------------- */
$('bk-in').addEventListener('click', () => {
  $('bk-file').value = ''; // 同じファイルをもう一度選んでも読み込めるように
  $('bk-file').click();
});
$('bk-file').addEventListener('change', () => {
  const f = $('bk-file').files && $('bk-file').files[0];
  if (f) readBackupFile(f);
});

const NOT_BACKUP = 'このファイルはなにつくろのバックアップではありません。「書き出す」で作ったファイル（nanitsukuro-backup-….json）を選んでください';
function backupError(message) {
  $('bk-msg').textContent = message;
  showToast(message, { ms: 8000 });
}

function readBackupFile(f) {
  $('bk-msg').textContent = ''; // 前の案内を消す
  if (f.size > 5 * 1024 * 1024) { backupError('ファイルが大きすぎます（5MBまで）。' + NOT_BACKUP); return; }
  const reader = new FileReader();
  reader.onerror = () => backupError('ファイルを読めませんでした。もう一度お試しください');
  reader.onload = () => {
    let file;
    try {
      file = JSON.parse(String(reader.result));
    } catch (e) {
      backupError(NOT_BACKUP);
      return;
    }
    const data = checkBackup(file);
    if (!data) { backupError(NOT_BACKUP); return; }
    const mode = document.querySelector('input[name="bk-mode"]:checked').value;
    applyBackup(data, mode);
  };
  reader.readAsText(f);
}

// ファイルの中身を確かめ、使える形に整える（形が違うものは捨てる。だめなら null）
function checkBackup(file) {
  if (!file || typeof file !== 'object' || file.app !== 'nanitsukuro' || !file.data || typeof file.data !== 'object') return null;
  const d = file.data;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const isRecipe = (r) => r && typeof r === 'object' && typeof r.id === 'string' && typeof r.name === 'string' && r.name.trim();
  const recipes = arr(d.myRecipes).filter(isRecipe).map((r) => Object.assign({}, r, {
    main: arr(r.main).filter((x) => typeof x === 'string'),
    buy: arr(r.buy).filter((x) => typeof x === 'string'),
    ings: arr(r.ings).filter((x) => x && typeof x.n === 'string'),
    steps: arr(r.steps).filter((x) => typeof x === 'string'),
    kind: KINDS.includes(r.kind) ? r.kind : 'その他',
    sys: SYSTEMS.includes(r.sys) ? r.sys : 'なし',
    ill: ILLUSTRATIONS.some((x) => x.no === Number(r.ill)) ? Number(r.ill) : 23,
    url: normalizeUrl(r.url),
    sv: Number.isInteger(Number(r.sv)) && Number(r.sv) >= 1 && Number(r.sv) <= 10 ? Number(r.sv) : 2,
  }));
  const servings = {};
  if (d.servings && typeof d.servings === 'object' && !Array.isArray(d.servings)) {
    Object.entries(d.servings).forEach(([k, v]) => { if (Number.isInteger(v) && v >= 1 && v <= 10) servings[k] = v; });
  }
  return {
    myRecipes: recipes,
    hiddenBundled: arr(d.hiddenBundled).filter((x) => typeof x === 'string'),
    servings,
    customIngredients: arr(d.customIngredients).filter((c) => c && typeof c.name === 'string' && c.name.trim() && CATEGORIES.includes(c.cat)),
    stock: Array.isArray(d.stock) ? d.stock.filter((s) => s && typeof s.name === 'string' && s.name.trim()).map((s) => (s.custom ? { name: s.name, on: !!s.on, custom: true } : { name: s.name, on: !!s.on })) : null,
    today: readMenu(d.today),
    history: arr(d.history).map(readMenu).filter(Boolean),
  };
}

async function applyBackup(data, mode) {
  const days = data.history.length;
  if (mode === 'replace') {
    // 置き換え：件数つきで確認する
    const nowRecipes = getMyRecipes().length;
    const nowDays = getHistory().length;
    const ok = await confirmDialog({
      title: '今のデータを置き換えますか？',
      text: '今のレシピ' + nowRecipes + '件・献立' + nowDays + '日分が、ファイルの内容（レシピ' + data.myRecipes.length + '件・献立' + days + '日分）に置き換わります。元に戻せません。',
      okLabel: '置き換える',
      danger: true,
    });
    if (!ok) { $('bk-msg').textContent = '読み込みをやめました'; return; }
    store.set('myRecipes', data.myRecipes);
    store.set('hiddenBundled', data.hiddenBundled);
    store.set('servings', data.servings);
    store.set('customIngredients', data.customIngredients);
    if (data.stock) store.set('stock', data.stock); else store.remove('stock');
    store.set('history', data.history);
    if (data.today) store.set('today', data.today); else store.remove('today');
  } else {
    // 追加：同じ id のレシピはファイルの内容にする。ほかは今のデータに足す
    const mine = getMyRecipes();
    data.myRecipes.forEach((r) => {
      const i = mine.findIndex((x) => x.id === r.id);
      if (i >= 0) mine[i] = r; else mine.push(r);
    });
    store.set('myRecipes', mine);
    store.set('hiddenBundled', [...new Set(getHiddenIds().concat(data.hiddenBundled))]);
    store.set('servings', Object.assign({}, data.servings, store.get('servings', {}) || {}));
    const custom = getCustomIngredients();
    data.customIngredients.forEach((c) => { if (!custom.some((x) => normalizeWord(x.name) === normalizeWord(c.name))) custom.push(c); });
    store.set('customIngredients', custom);
    if (data.stock) {
      const list = getStockList();
      data.stock.forEach((s) => { if (!list.some((x) => x.name === s.name)) list.push(Object.assign({ words: [] }, s)); });
      saveStockList(list);
    }
    // 献立：同じ日は料理を足す（同じ料理は1つ）
    const history = getHistory();
    const mergeDay = (list, day) => {
      const hit = list.find((h) => h.date === day.date);
      if (!hit) { list.push(day); return; }
      day.items.forEach((it) => { if (!hit.items.some((x) => x.id === it.id)) hit.items.push(it); });
    };
    data.history.forEach((d) => mergeDay(history, d));
    if (data.today) {
      if (data.today.date === appToday()) {
        const menu = getToday();
        data.today.items.forEach((it) => { if (!menu.items.some((x) => x.id === it.id)) menu.items.push(it); });
        saveToday(menu);
      } else if (data.today.items.length) {
        mergeDay(history, data.today);
      }
    }
    history.sort((a, b) => (a.date < b.date ? 1 : -1));
    store.set('history', history);
  }
  tidyImportedLineRecipes(); // 前のLINEレシピのファイルを読み込んだとき、同梱と重ならないようにする
  getToday(); // 日付が古ければ履歴へ移す
  buildWordIndex();
  updateTodayBadge();
  pick.selected.forEach((n) => { if (!getAllIngredients().some((x) => x.name === n)) pick.selected.delete(n); });
  const done = 'レシピ' + data.myRecipes.length + '件・献立' + days + '日分を' + (mode === 'replace' ? '読み込みました（置き換え）' : '読み込みました（追加）');
  renderSettings();
  $('bk-msg').textContent = done;
  showToast(done);
}

/* ---------------------------------------------------------
   ボタンのつなぎこみ
   --------------------------------------------------------- */
// 下のタブ
document.querySelectorAll('.tab').forEach((t) => {
  t.addEventListener('click', () => { view.history = []; go(t.dataset.tab); });
});
// data-go="画面名" の付いたボタンは、その画面へ
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b) go(b.dataset.go);
});
// 詳細の「戻る」（登録の「×」はステップ6の部分でつなぐ）
$('detail-back').addEventListener('click', goBack);

/* ---------------------------------------------------------
   はじめに表示する
   --------------------------------------------------------- */
tidyImportedLineRecipes(); // 読み込んだままのLINEレシピは、同梱のほうを使う
getToday(); // 日付が変わっていれば、前の日の献立を履歴へ移す
updateTodayBadge();
go('home', { focus: false });
if (!storageOk) {
  showToast('この端末では保存できません。閉じると、登録したレシピや献立は消えます', { ms: 8000 });
}
