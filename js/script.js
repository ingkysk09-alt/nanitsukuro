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
