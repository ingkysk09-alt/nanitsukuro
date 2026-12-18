/* =========================================================
   なにつくろ 画面の動き
   ステップ0：土台（画面の切り替え・下のタブ・案内の帯・確認ダイアログ・保存の仕組み）
   ========================================================= */
'use strict';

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
  if (open) $('m-edit').focus();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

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
// 設定で食材を足したときは、ステップ8で作り直す
let wordIndex = new Map();
function buildWordIndex() {
  wordIndex = new Map();
  const add = (word, name) => {
    const key = normalizeWord(word);
    if (key && !wordIndex.has(key)) wordIndex.set(key, name);
  };
  INGREDIENTS.forEach((ing) => { add(ing.name, ing.name); ing.words.forEach((w) => add(w, ing.name)); });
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
  const hidden = new Set(getHiddenIds());
  return BUNDLED_RECIPES.filter((r) => !hidden.has(r.id)).concat(getMyRecipes());
}
function findRecipe(id) {
  return getAllRecipes().find((r) => r.id === id) || null;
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
  if (r.buy && r.buy.length) {
    const buy = el('span', 'buy');
    buy.innerHTML = '<svg class="buy-icon" aria-hidden="true"><use href="#i-cart"/></svg>';
    buy.appendChild(el('span', 'sr-only', '買い足し：'));
    buy.appendChild(document.createTextNode(r.buy.join('・')));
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
  view.detailId = id;
  go('detail');
}
RENDERERS.detail = () => {
  const r = findRecipe(view.detailId);
  if (!r) return;
  $('h-detail').textContent = r.name;
  const art = $('detail-art');
  art.innerHTML = '';
  art.appendChild(illustrationImg(r, 140));
};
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
// 詳細の「戻る」・登録の「×」（×で閉じるときの確認はステップ6で入れる）
$('detail-back').addEventListener('click', goBack);
$('reg-close').addEventListener('click', goBack);

/* ---------------------------------------------------------
   はじめに表示する
   --------------------------------------------------------- */
go('home', { focus: false });
if (!storageOk) {
  showToast('この端末では保存できません。閉じると、登録したレシピや献立は消えます', { ms: 8000 });
}
