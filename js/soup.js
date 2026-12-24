/* =========================================================
   なにつくろ 余り野菜スープ
   味つけの「型」を選び、余っている野菜を好きに入れるスープ。
   選んだ味と野菜から、材料と作り方の文を組み立てる（分量は2人前・水500ml）
   ここは内容（データ）と組み立てだけ。画面の表示は script.js
   ========================================================= */
'use strict';

const SOUP_ID = 'soup';

// 一覧に出す1枚（材料と作り方は buildSoup で作る）
const SOUP_RECIPE = {
  id: SOUP_ID, name: '余り野菜スープ', kind: '汁物', sys: 'なし', ill: 15, time: 15, sv: 2,
  main: [], buy: [], ings: [], steps: [], soup: true,
};

// 野菜を入れる順番。root＝水から煮る、mid＝煮立ってから5分、quick＝最後に1〜2分
const SOUP_VEGS = {
  root: ['にんじん', '大根', 'じゃがいも', 'ごぼう', 'れんこん', 'さつまいも', '里芋'],
  mid: ['玉ねぎ', '長ねぎ', '白菜', 'キャベツ', 'えのき', 'しいたけ', '舞茸', 'エリンギ', 'たけのこ', 'なす', 'ピーマン', '長いも'],
  quick: ['もやし', 'にら', 'レタス', '豆苗', 'コーン', 'トマト'],
};
// 足すとおかずに近くなるもの
const SOUP_EXTRAS = ['卵', '豆腐', '春雨', '豚肉'];

// 材料1つ分を短く書くための関数：名前, 数字の前, 数, 数字の後ろ
const soupIng = (n, a, q, b) => ({ n, a: a || '', q: q || '', b: b || '', g: '味つけ' });

// 味つけ12種類。base＝野菜と一緒に入れる、thick＝とろみをつける、last＝仕上げに入れる、end＝仕上げの文
const SOUP_FLAVORS = [
  { id: 'k1', group: '韓国風', sys: '韓', ill: 26, name: 'ピリ辛コチュジャン',
    base: [soupIng('ダシダ', '小さじ', '2'), soupIng('コチュジャン', '小さじ', '2'), soupIng('醤油', '小さじ', '1'), soupIng('にんにく（チューブ）', '', '2', 'cm')],
    last: [soupIng('ごま油', '小さじ', '1')], end: 'ごま油をたらす。' },
  { id: 'k2', group: '韓国風', sys: '韓', ill: 15, name: 'あっさりごま油',
    base: [soupIng('ダシダ', '小さじ', '2'), soupIng('醤油', '小さじ', '1'), soupIng('にんにく（チューブ）', '', '2', 'cm')],
    last: [soupIng('ごま油', '小さじ', '2'), soupIng('いりごま', '小さじ', '2')], end: 'ごま油をたらし、いりごまをふる。' },
  { id: 'k3', group: '韓国風', sys: '韓', ill: 26, name: 'スンドゥブ風',
    base: [soupIng('ダシダ', '小さじ', '2'), soupIng('豆板醤', '小さじ', '1/2'), soupIng('醤油', '小さじ', '1'), soupIng('にんにく（チューブ）', '', '2', 'cm')],
    last: [soupIng('唐辛子（一味・七味）', '少々')], end: '唐辛子をふる。' },
  { id: 'k4', group: '韓国風', sys: '韓', ill: 26, name: '味噌チゲ風',
    base: [soupIng('ダシダ', '小さじ', '1'), soupIng('コチュジャン', '小さじ', '1'), soupIng('にんにく（チューブ）', '', '2', 'cm')],
    last: [soupIng('味噌', '大さじ', '1')], end: '火を弱めて味噌を溶き入れ、煮立つ前に火を止める。' },
  { id: 'c1', group: '中華風', sys: '中', ill: 15, name: '鶏ガラ醤油',
    base: [soupIng('鶏ガラスープの素', '小さじ', '2'), soupIng('醤油', '小さじ', '1')],
    last: [soupIng('ごま油', '小さじ', '1'), soupIng('こしょう', '少々')], end: 'ごま油をたらし、こしょうをふる。' },
  { id: 'c2', group: '中華風', sys: '中', ill: 15, name: '酸辣湯風', thick: true,
    base: [soupIng('鶏ガラスープの素', '小さじ', '2'), soupIng('醤油', '小さじ', '2')],
    last: [soupIng('酢', '大さじ', '1'), soupIng('ラー油', '少々')], end: '火を止めて酢を加え、ラー油をたらす。' },
  { id: 'c3', group: '中華風', sys: '中', ill: 26, name: '担々ごま味噌',
    base: [soupIng('鶏ガラスープの素', '小さじ', '2'), soupIng('豆板醤', '小さじ', '1/2')],
    last: [soupIng('味噌', '小さじ', '2'), soupIng('すりごま', '大さじ', '2'), soupIng('ラー油', '少々')], end: '火を弱めて味噌を溶き入れ、すりごまを混ぜる。煮立つ前に火を止め、ラー油をたらす。' },
  { id: 'c4', group: '中華風', sys: '中', ill: 15, name: 'オイスターとろみ', thick: true,
    base: [soupIng('鶏ガラスープの素', '小さじ', '1'), soupIng('オイスターソース', '小さじ', '2'), soupIng('醤油', '小さじ', '1'), soupIng('しょうが（チューブ）', '', '2', 'cm')],
    last: [], end: '' },
  { id: 'j1', group: '和風', sys: '和', ill: 14, name: '味噌汁',
    base: [soupIng('和風だしの素', '小さじ', '1')],
    last: [soupIng('味噌', '大さじ', '2')], end: '火を弱めて味噌を溶き入れ、煮立つ前に火を止める。' },
  { id: 'j2', group: '和風', sys: '和', ill: 14, name: '白だししょうが',
    base: [soupIng('白だし', '大さじ', '3'), soupIng('しょうが（チューブ）', '', '2', 'cm')],
    last: [], end: '' },
  { id: 'j3', group: '和風', sys: '和', ill: 14, name: '柚子胡椒',
    base: [soupIng('白だし', '大さじ', '2')],
    last: [soupIng('柚子胡椒', '小さじ', '1/2')], end: '火を止めて、柚子胡椒を溶き入れる。' },
  { id: 'j4', group: '和風', sys: '和', ill: 14, name: '和風カレー',
    base: [soupIng('めんつゆ（3倍濃縮）', '大さじ', '1と1/2')],
    last: [soupIng('カレールー', '', '1', 'かけ')], end: '火を止めてカレールーを溶かし、弱火で混ぜながら、軽くとろみがつくまで煮る（約2分）。' },
];

// 選んだ味と野菜から、いつものレシピと同じ形（材料・作り方）を作る
function buildSoup(flavorId, vegs, extras) {
  const f = SOUP_FLAVORS.find((x) => x.id === flavorId) || SOUP_FLAVORS[0];
  const has = (name) => extras.includes(name);
  const root = vegs.filter((v) => SOUP_VEGS.root.includes(v));
  const quick = vegs.filter((v) => SOUP_VEGS.quick.includes(v));
  // 自分で足した野菜など、順番の表にないものは mid として扱う
  let mid = vegs.filter((v) => !root.includes(v) && !quick.includes(v));
  // 白菜は、かたい芯を先に、葉を最後に入れる
  if (mid.includes('白菜')) {
    mid = mid.map((v) => (v === '白菜' ? '白菜の芯' : v));
    quick.push('白菜の葉');
  }

  const ings = [
    { n: vegs.length ? vegs.join('・') : '余っている野菜', a: vegs.length > 1 ? '合わせて' : '', q: '200〜250', b: 'g', g: '' },
  ];
  if (has('豚肉')) ings.push({ n: '豚こま肉', a: '', q: '100', b: 'g', g: '' });
  if (has('豆腐')) ings.push({ n: '豆腐', a: '', q: '150', b: 'g', g: '' });
  if (has('春雨')) ings.push({ n: '春雨（乾燥）', a: '', q: '20', b: 'g', g: '' });
  if (has('卵')) ings.push({ n: '卵', a: '', q: '1', b: '個', g: '' });
  ings.push({ n: '水', a: '', q: '500', b: 'ml', g: '' });
  ings.push(...f.base);
  if (f.thick) ings.push(soupIng('片栗粉', '小さじ', '2'), soupIng('水（片栗粉を溶く）', '大さじ', '1'));
  ings.push(...f.last);

  const steps = [];
  steps.push('野菜を食べやすい大きさに切る。' + (root.length ? root.join('・') + 'は、早く火が通るように薄めに切る。' : '') + (has('豆腐') ? '豆腐はさいの目に切る。' : ''));
  if (!vegs.length) {
    steps.push('鍋に水と、にんじん・大根・いもなどのかたい野菜を入れて中火にかける。煮立ったら、やわらかくなるまで煮る（約8分）。かたい野菜がなければ、水だけ煮立てる。');
  } else if (root.length) {
    steps.push('鍋に水と' + root.join('・') + 'を入れて中火にかける。煮立ったら弱めの中火で、やわらかくなるまで煮る（約8分）。');
  } else {
    steps.push('鍋に水を入れて、中火で煮立てる。');
  }
  if (has('豚肉')) steps.push('豚肉をほぐしながら加え、色が完全に変わるまで煮る（約3分）。アクを取る。');

  const names = f.base.map((x) => x.n.replace(/（.*?）/g, '')).join('・');
  const second = (vegs.length ? mid : ['玉ねぎ・白菜の芯・きのこなど']).concat(has('春雨') ? ['春雨'] : []);
  steps.push(second.length ? names + 'と、' + second.join('・') + 'を加えて5分煮る。' : names + 'を加えて混ぜる。');

  const third = (vegs.length ? quick : ['もやし・にら・葉物など']).concat(has('豆腐') ? ['豆腐'] : []);
  if (third.length) steps.push(third.join('・') + 'を加えて、1〜2分煮る。');
  if (f.thick) steps.push('片栗粉を水で溶き、混ぜながら加える。とろみがつくまで煮立てる（約1分）。');
  if (has('卵')) steps.push('溶いた卵を細く回し入れ、ふんわり固まるまで煮る（約1分）。');
  steps.push(f.end + '味見をして、薄ければ塩を少し足す。');

  return Object.assign({}, SOUP_RECIPE, {
    name: SOUP_RECIPE.name + '（' + f.name + '）', sys: f.sys, ill: f.ill, time: root.length || !vegs.length ? 20 : 15, ings, steps,
  });
}

// レシピ帳では、汁物の先頭に並べる
BUNDLED_RECIPES.splice(Math.max(0, BUNDLED_RECIPES.findIndex((r) => r.kind === '汁物')), 0, SOUP_RECIPE);
