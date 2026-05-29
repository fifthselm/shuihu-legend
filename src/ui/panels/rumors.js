// 水浒好汉传 V1.5.6 — 江湖传闻板
const RUMORS_POOL = [
  "梁山泊近日来了一位云游道士，自称能卜算吉凶，寨中好汉纷纷前去问卦。",
  "祝家庄正在招兵买马，据说已聚集三千庄客，日夜操练枪棒阵法。",
  "东京城内风传：高太尉欲调遣禁军围剿梁山，朝中已有大臣联名上书。",
  "阳谷县的猎户说，景阳冈上又有猛虎出没，县令悬赏百两求勇士除害。",
  "沧州牢城营走脱了一名配军，传闻此人武艺高强，曾一棍打翻十八名解差。",
  "浔阳江头，有商船遇劫，劫匪自称混江龙手下，水性极佳，来去无踪。",
  "蓟州城二仙山下，有道人炼丹，据说丹成之日紫气冲天，引得四方豪杰围观。",
  "大名府梁中书为岳父蔡太师筹备生辰纲，金银珠宝装了十辆太平车，不日启程。",
  "沂水县百丈村近日出了一条好汉，臂力过人，能倒拔垂杨柳，乡人皆呼为小霸王。",
  "江州酒楼题壁诗一事闹得满城风雨，知府下令全城戒严，搜捕题诗之人。",
  "十字坡的消息传来：张青夫妇的酒店生意红火，但过往客商总有去无回。",
  "曾头市曾家五虎放出话来，要与梁山泊一决高下，已派人送来挑战书。",
  "东平府董平新练了一支铁骑，号称双枪无敌，连败周围三寨绿林。",
  "青州城外清风山上，近日聚了一批好汉，劫富济贫，官府围剿数次未果。",
  "北京大名府的玉麒麟卢员外，据传家财万贯，棍棒天下无对。",
];

let _dailyRumors = [];
let _rumorDate = "";

function today() {
  return new Date().toISOString().slice(0, 10);
}

function seededShuffle(arr, seed) {
  const a = [...arr];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 16807 + 0) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function getDailyRumors() {
  const t = today();
  if (_rumorDate === t && _dailyRumors.length > 0) return _dailyRumors;
  const seed = t.split("-").reduce((s, n) => s * 31 + parseInt(n), 0);
  _dailyRumors = seededShuffle(RUMORS_POOL, seed).slice(0, 8);
  _rumorDate = t;
  return _dailyRumors;
}

export function renderRumors(state) {
  const rumors = getDailyRumors();
  const now = Date.now();
  const items = rumors.map((r, i) => {
    const hour = 8 + Math.floor(i * 1.5);
    const ts = `${today()} ${String(hour).padStart(2, "0")}:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}`;
    return `<div class="rumor-item" style="padding:10px 12px;margin-bottom:6px;background:rgba(251,191,36,0.04);border-left:3px solid #78350f;border-radius:4px">
      <div style="font-size:13px;color:#e2e8f0;line-height:1.7">${r}</div>
      <div style="font-size:10px;color:#6b7280;margin-top:4px">🕐 ${ts}</div>
    </div>`;
  }).join("");
  return `<section class="panel" style="margin:8px">
    <div class="panel-heading">
      <div><h2>📜 江湖传闻</h2><p>${today()} · 共${rumors.length}条传闻</p></div>
    </div>
    ${items}
  </section>`;
}
