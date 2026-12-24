/* =========================================================
   なにつくろ 基本のデータ（食材・別名・常備調味料・料理イラスト）
   元の資料：docs/recipes-draft.md「A. 基本の食材」、docs/seasonings-draft.md、docs/illustrations-draft.md
   ここは「最初の状態」。利用者が設定で足した食材・調味料は、ブラウザの中に別に保存する。
   ========================================================= */
'use strict';

// 食材のカテゴリ（この順でタブに並ぶ。開いたときは「肉」）
const CATEGORIES = ['肉', '魚', '野菜', '卵・乳製品', 'その他'];

// 食材ボタン（61種）。words は別名：検索と、登録画面で材料から主な食材を見つけるときに使う
const INGREDIENTS = [
  // 肉
  { name: '豚肉', cat: '肉', words: ['ぶたにく', '豚こま', '豚コマ', '豚小間', '豚バラ', '豚ばら', '豚ロース', '豚もも', '豚肩', '豚ヒレ', '豚しゃぶ', 'ぶた肉'] },
  { name: '鶏もも肉', cat: '肉', words: ['とりももにく', '鶏もも', '鶏モモ', 'とりもも', '鶏肉', 'とり肉', '鳥肉'] },
  { name: '鶏むね肉', cat: '肉', words: ['とりむねにく', '鶏むね', '鶏ムネ', '鶏胸', 'とりむね'] },
  { name: '手羽先・手羽元', cat: '肉', words: ['てばさき', 'てばもと', '手羽先', '手羽元', '手羽中', '手羽'] },
  { name: '牛肉', cat: '肉', words: ['ぎゅうにく', '牛こま', '牛コマ', '牛小間', '牛バラ', '牛ロース', '牛もも', '牛切り落とし', 'ぎゅう肉'] },
  { name: 'ひき肉', cat: '肉', words: ['ひきにく', '挽き肉', '挽肉', '合いびき', '合挽', '合びき', 'ミンチ', '豚ひき', '鶏ひき', '牛ひき'] },
  { name: '砂肝', cat: '肉', words: ['すなぎも', '砂ぎも'] },
  { name: 'ささみ', cat: '肉', words: ['ササミ', '笹身', 'ささ身'] },
  { name: 'ベーコン', cat: '肉', words: [] },
  { name: '生ハム', cat: '肉', words: ['なまはむ'] },
  // 魚
  { name: 'えび', cat: '魚', words: ['海老', 'エビ', 'むきえび'] },
  { name: '刺身', cat: '魚', words: ['さしみ', 'お刺身', '刺し身'] },
  { name: 'ツナ缶', cat: '魚', words: ['ツナ', 'シーチキン'] },
  // 野菜
  { name: '玉ねぎ', cat: '野菜', words: ['たまねぎ', '玉葱', 'タマネギ', '新玉ねぎ'] },
  { name: 'にんじん', cat: '野菜', words: ['人参', 'ニンジン'] },
  { name: 'にんにく', cat: '野菜', words: ['ニンニク', '大蒜'] },
  { name: '豆苗', cat: '野菜', words: ['とうみょう'] },
  { name: 'じゃがいも', cat: '野菜', words: ['じゃが芋', 'ジャガイモ', '馬鈴薯', 'メークイン', '男爵いも'] },
  { name: 'キャベツ', cat: '野菜', words: ['きゃべつ', '春キャベツ'] },
  { name: '白菜', cat: '野菜', words: ['はくさい', 'ハクサイ'] },
  { name: '大根', cat: '野菜', words: ['だいこん', 'ダイコン'] },
  { name: 'もやし', cat: '野菜', words: ['モヤシ'] },
  { name: 'きゅうり', cat: '野菜', words: ['胡瓜', 'キュウリ'] },
  { name: 'トマト', cat: '野菜', words: ['ミニトマト', 'プチトマト'] },
  { name: 'なす', cat: '野菜', words: ['茄子', 'ナス'] },
  { name: 'ピーマン', cat: '野菜', words: [] },
  { name: '長ねぎ', cat: '野菜', words: ['ながねぎ', '長ネギ', '白ねぎ', '白ネギ', '青ねぎ', '小ねぎ', '万能ねぎ', 'ねぎ', 'ネギ', '葱'] },
  { name: 'にら', cat: '野菜', words: ['ニラ', '韮'] },
  { name: 'ごぼう', cat: '野菜', words: ['牛蒡', 'ゴボウ'] },
  { name: 'れんこん', cat: '野菜', words: ['蓮根', 'レンコン'] },
  { name: 'さつまいも', cat: '野菜', words: ['さつま芋', 'サツマイモ'] },
  { name: '里芋', cat: '野菜', words: ['さといも', 'サトイモ', '里いも', '冷凍里芋'] },
  { name: 'レタス', cat: '野菜', words: [] },
  { name: '長いも', cat: '野菜', words: ['長芋', 'ながいも', '山芋', 'とろろ'] },
  { name: 'コーン', cat: '野菜', words: ['とうもろこし', 'トウモロコシ', 'コーン缶'] },
  { name: 'アボカド', cat: '野菜', words: ['アボガド'] },
  { name: 'たけのこ', cat: '野菜', words: ['筍', 'タケノコ'] },
  { name: 'えのき', cat: '野菜', words: ['えのき茸', 'エノキ'] },
  { name: 'しいたけ', cat: '野菜', words: ['椎茸', 'シイタケ'] },
  { name: '舞茸', cat: '野菜', words: ['まいたけ', 'マイタケ'] },
  { name: 'エリンギ', cat: '野菜', words: [] },
  // 卵・乳製品
  { name: '卵', cat: '卵・乳製品', words: ['たまご', '玉子', 'タマゴ', '溶き卵'] },
  { name: '牛乳', cat: '卵・乳製品', words: ['ぎゅうにゅう', 'ミルク'] },
  { name: 'チーズ', cat: '卵・乳製品', words: ['スライスチーズ', 'プロセスチーズ'] },
  { name: 'ヨーグルト', cat: '卵・乳製品', words: [] },
  // その他
  { name: '豆腐', cat: 'その他', words: ['とうふ', '木綿豆腐', '絹豆腐', '絹ごし豆腐'] },
  { name: '油揚げ', cat: 'その他', words: ['油あげ', 'あぶらあげ', '薄揚げ', 'お揚げ'] },
  { name: '厚揚げ', cat: 'その他', words: ['あつあげ', '生揚げ'] },
  { name: 'ちくわ', cat: 'その他', words: ['竹輪', 'チクワ'] },
  { name: 'わかめ', cat: 'その他', words: ['ワカメ', '若布'] },
  { name: '春雨', cat: 'その他', words: ['はるさめ'] },
  { name: '切り干し大根', cat: 'その他', words: ['きりぼしだいこん', '切干大根', '切り干し'] },
  { name: 'キムチ', cat: 'その他', words: ['白菜キムチ'] },
  { name: '餃子の皮', cat: 'その他', words: ['ぎょうざの皮', 'ギョウザの皮'] },
  { name: '春巻きの皮', cat: 'その他', words: ['はるまきのかわ', '春巻の皮'] },
  { name: '焼き鳥缶', cat: 'その他', words: ['やきとり缶', '焼鳥缶'] },
  { name: 'トマト缶', cat: 'その他', words: ['カットトマト', 'ホールトマト', 'トマト水煮'] },
  { name: 'ごはん', cat: 'その他', words: ['ご飯', '白米', '白ごはん', '米'] },
  { name: 'うどん', cat: 'その他', words: ['冷凍うどん', 'ゆでうどん'] },
  { name: 'パスタ', cat: 'その他', words: ['スパゲッティ', 'スパゲティ'] },
  { name: '中華麺', cat: 'その他', words: ['ちゅうかめん', '中華めん', '焼きそば麺', 'ラーメン'] },
];

// どちらかがあれば作れる食材（「トマト」と「トマト缶」）
const SUBSTITUTES = [['トマト', 'トマト缶']];

// 常備調味料の初期値（47種はオン、パン粉・シチュールー・粉チーズはオフ）。words は別名
const SEASONINGS = [
  // 基本
  { name: '塩', on: true, words: ['しお', '食塩', '塩こしょう', '塩コショウ'] },
  { name: 'こしょう', on: true, words: ['胡椒', 'コショウ', '黒こしょう', 'ブラックペッパー'] },
  { name: '砂糖', on: true, words: ['さとう', 'きび砂糖', '上白糖', 'てんさい糖'] },
  { name: '醤油', on: true, words: ['しょうゆ', 'しょう油', '濃口醤油', '薄口醤油'] },
  { name: '味噌', on: true, words: ['みそ', 'ミソ'] },
  { name: '酢', on: true, words: ['お酢', '米酢', '穀物酢'] },
  { name: '酒', on: true, words: ['料理酒', '日本酒'] },
  { name: 'みりん', on: true, words: ['味醂', 'みりん風調味料'] },
  { name: 'サラダ油', on: true, words: ['油', '米油', 'キャノーラ油', '揚げ油'] },
  { name: 'ごま油', on: true, words: ['胡麻油', 'ゴマ油'] },
  { name: 'オリーブオイル', on: true, words: ['オリーブ油'] },
  { name: 'バター', on: true, words: ['有塩バター'] },
  // だし・スープの素
  { name: '和風だしの素', on: true, words: ['ほんだし', 'だしの素', '顆粒だし'] },
  { name: '鶏ガラスープの素', on: true, words: ['中華スープの素', '鶏がらスープの素', 'ウェイパー', '創味シャンタン'] },
  { name: 'コンソメ', on: true, words: ['コンソメキューブ', '顆粒コンソメ', '洋風スープの素'] },
  { name: 'めんつゆ', on: true, words: ['麺つゆ'] },
  { name: '白だし', on: true, words: [] },
  { name: 'ダシダ', on: true, words: [] },
  // ソース・たれ
  { name: 'マヨネーズ', on: true, words: ['マヨ'] },
  { name: 'ケチャップ', on: true, words: ['トマトケチャップ'] },
  { name: '中濃ソース', on: true, words: ['ウスターソース', 'とんかつソース', 'ソース'] },
  { name: 'オイスターソース', on: true, words: ['牡蠣油'] },
  { name: 'ポン酢', on: true, words: ['ぽん酢', 'ポン酢しょうゆ'] },
  { name: '焼肉のたれ', on: true, words: ['焼き肉のたれ', '焼肉のタレ'] },
  { name: '豆板醤', on: true, words: ['トウバンジャン'] },
  { name: 'コチュジャン', on: true, words: [] },
  { name: '甜麺醤', on: true, words: ['テンメンジャン'] },
  { name: 'カレールー', on: true, words: ['カレーのルー', 'カレー粉'] },
  { name: 'シチュールー', on: false, words: ['シチューのルー', 'クリームシチューのルー'] },
  // 粉・その他
  { name: '片栗粉', on: true, words: ['かたくり粉'] },
  { name: 'タピオカ粉', on: true, words: ['タピオカスターチ', 'タピオカでん粉', 'タピオカ澱粉'] },
  { name: '小麦粉', on: true, words: ['薄力粉'] },
  { name: 'パン粉', on: false, words: [] },
  { name: 'ごま', on: true, words: ['すりごま', 'いりごま', '白ごま', '胡麻'] },
  { name: 'はちみつ', on: true, words: ['蜂蜜', 'ハチミツ'] },
  { name: '赤ワイン', on: true, words: [] },
  { name: '白ワイン', on: true, words: [] },
  { name: 'バルサミコ酢', on: true, words: [] },
  { name: '唐辛子（一味・七味）', on: true, words: ['一味', '七味', '一味唐辛子', '七味唐辛子', '赤唐辛子', '鷹の爪'] },
  { name: 'ラー油', on: true, words: ['辣油'] },
  { name: 'しょうが（チューブ）', on: true, words: ['おろししょうが', 'しょうが', '生姜', 'ショウガ'] },
  { name: 'にんにく（チューブ）', on: true, words: ['おろしにんにく'] },
  { name: 'わさび（チューブ）', on: true, words: ['わさび', 'ワサビ'] },
  { name: 'からし（チューブ）', on: true, words: ['からし', '練りからし', 'カラシ'] },
  { name: '鰹節', on: true, words: ['かつお節', 'かつおぶし', 'おかか'] },
  { name: 'のり', on: true, words: ['海苔', '刻み海苔', '焼きのり'] },
  { name: '青のり', on: true, words: [] },
  { name: 'パセリ（乾燥）', on: true, words: ['パセリ', 'ドライパセリ'] },
  { name: '粉チーズ', on: false, words: ['パルメザンチーズ'] },
  { name: '柚子胡椒', on: true, words: ['ゆずこしょう', 'ゆず胡椒'] },
];

// 料理イラスト26種類（24〜26は 2026-12-24 に追加。並びは選びやすい順、番号は docs/illustrations-draft.md と同じ。画像は img/dishes/）
const ILLUSTRATIONS = [
  { no: 1, name: '焼き物（肉・野菜）', file: '01-yaki.svg' },
  { no: 2, name: '焼き魚・魚のソテー', file: '02-sakana.svg' },
  { no: 3, name: '餃子・焼売', file: '03-gyoza.svg' },
  { no: 24, name: 'チヂミ・お好み焼き', file: '24-chijimi.svg' },
  { no: 4, name: '肉・魚の炒め物', file: '04-itame-niku.svg' },
  { no: 5, name: '野菜の炒め物', file: '05-itame-yasai.svg' },
  { no: 6, name: '煮物（和・中）', file: '06-nimono.svg' },
  { no: 7, name: '洋風煮込み', file: '07-nikomi.svg' },
  { no: 8, name: '鍋', file: '08-nabe.svg' },
  { no: 9, name: '揚げ物', file: '09-agemono.svg' },
  { no: 10, name: '卵料理', file: '10-tamago.svg' },
  { no: 11, name: 'グラタン・チーズ焼き', file: '11-gratin.svg' },
  { no: 12, name: 'サラダ・マリネ', file: '12-salad.svg' },
  { no: 13, name: '和え物・おひたし・漬物', file: '13-aemono.svg' },
  { no: 14, name: '味噌汁・和の汁', file: '14-misoshiru.svg' },
  { no: 15, name: '中華・韓国風スープ', file: '15-chuka-soup.svg' },
  { no: 26, name: '赤いピリ辛スープ', file: '26-akai-soup.svg' },
  { no: 16, name: '洋風スープ', file: '16-yo-soup.svg' },
  { no: 17, name: '丼', file: '17-don.svg' },
  { no: 18, name: 'カレー', file: '18-curry.svg' },
  { no: 19, name: 'オムライス', file: '19-gohan.svg' },
  { no: 25, name: '炒めご飯', file: '25-chahan.svg' },
  { no: 20, name: 'パスタ', file: '20-pasta.svg' },
  { no: 21, name: 'うどん', file: '21-udon.svg' },
  { no: 22, name: '中華麺', file: '22-chukamen.svg' },
  { no: 23, name: 'ソース・たれ', file: '23-sauce.svg' },
];

// 料理の種類（レシピ帳と作れる料理の絞り込みの順）
const KINDS = ['主菜', '副菜', '汁物', 'ご飯・麺', 'その他'];

// 系統。読み上げでは「和食」のように読ませる（A7）
const SYSTEMS = ['和', '洋', '中', '韓', 'なし'];
const SYSTEM_LABELS = { 和: '和食', 洋: '洋食', 中: '中華', 韓: '韓国料理' };
