// === 水浒好汉传 V1.5.6 — Session微决策系统 ===
// 12种江湖偶遇事件（GDD Ch3.4）

import { normalizeState } from "./state.js";

const RECRUIT_NAMES = ["张青", "孙二娘", "扈三娘", "时迁", "段景住", "白胜"];

const MICRO_EVENTS = [
  {
    id: "merchant_01",
    type: "商人",
    name: "云游商人",
    desc: "路旁一位货郎架起摊子，竹筐里摆着各色瓶罐，高声吆喝：'祖传秘方，童叟无欺！'",
    choices: {
      A: {
        text: "买体力药水(-500银)",
        apply(s) {
          if (s.resources.silver < 500) { s.__microMsg = "银两不足，买不了药水。"; return s; }
          s.resources.silver -= 500;
          s.inventory.staminaPotion = (s.inventory.staminaPotion || 0) + 1;
          s.__microMsg = "买到体力药水！";
          return s;
        },
      },
      B: {
        text: "讨价还价(50%概率)",
        apply(s) {
          if (Math.random() < 0.5) {
            if (s.resources.silver < 250) { s.__microMsg = "讨价成功但银两不够，遗憾错过。"; return s; }
            s.resources.silver -= 250;
            s.inventory.staminaPotion = (s.inventory.staminaPotion || 0) + 1;
            s.__microMsg = "讨价成功！半价买到体力药水。";
          } else {
            s.__microMsg = "商人不肯让步，讨价失败。";
          }
          return s;
        },
      },
      C: {
        text: "驱逐(+100银)",
        apply(s) {
          s.resources.silver += 100;
          s.__microMsg = "赶走商人，搜到100银两。";
          return s;
        },
      },
    },
  },
  {
    id: "warrior_01",
    type: "武者",
    name: "路遇教头",
    desc: "林间空地上一大汉正在舞枪，枪尖红缨翻飞如血。见你驻足，他收枪抱拳：'在下退役教头，见好汉面善，可愿比划两下？'",
    choices: {
      A: {
        text: "切磋(+经验)",
        apply(s) {
          s.resources.exp = (s.resources.exp || 0) + 50;
          s.__microMsg = "切磋过后，武艺精进，获得50经验。";
          return s;
        },
      },
      B: {
        text: "招募(消耗银两)",
        apply(s) {
          if (s.resources.silver < 800) { s.__microMsg = "银两不足，教头摇头离去。"; return s; }
          s.resources.silver -= 800;
          const name = RECRUIT_NAMES[Math.floor(Math.random() * RECRUIT_NAMES.length)];
          const id = "recruit_" + Date.now();
          s.team.push({ id, name, title: "江湖义士", level: 1, star: 1, power: 300, role: "战士", hp: 400, atk: 60, def: 15, speed: 8, equipped: "" });
          s.__microMsg = "教头推荐了好汉【" + name + "】加入队伍！";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "你径直离去。"; return s; },
      },
    },
  },
  {
    id: "refugee_01",
    type: "难民",
    name: "灾民求助",
    desc: "道旁一群衣衫褴褛的灾民正围着破锅煮树皮，见你经过纷纷跪倒：'好汉救命！家乡遭了蝗灾，求您发发慈悲！'",
    choices: {
      A: {
        text: "施舍(-300银,+声望)",
        apply(s) {
          if (s.resources.silver < 300) { s.__microMsg = "囊中羞涩，只能罢了。"; return s; }
          s.resources.silver -= 300;
          if (!s.rep) s.rep = { level: 1, points: 0, shopPurchases: {} };
          s.rep.points = (s.rep.points || 0) + 10;
          s.__microMsg = "灾民感恩戴德，聚义声望+10。";
          return s;
        },
      },
      B: {
        text: "指引去梁山(+1好汉)",
        apply(s) {
          const name = RECRUIT_NAMES[Math.floor(Math.random() * RECRUIT_NAMES.length)];
          const id = "refugee_" + Date.now();
          s.team.push({ id, name, title: "投奔义士", level: 1, star: 1, power: 250, role: "平民", hp: 350, atk: 50, def: 12, speed: 7, equipped: "" });
          s.__microMsg = "灾民中一位壮士【" + name + "】愿随你上梁山！";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "你狠心离去。"; return s; },
      },
    },
  },
  {
    id: "spy_01",
    type: "密探",
    name: "可疑人物",
    desc: "茶馆角落，一黑衣汉子压低帽檐，目光闪烁。袖口露出一角官府令牌，似是衙门暗探。",
    choices: {
      A: {
        text: "跟踪(+情报)",
        apply(s) {
          s.resources.heroSoul = (s.resources.heroSoul || 0) + 8;
          s.__microMsg = "跟踪得知官府近期将有大动作，情报+8将魂。";
          return s;
        },
      },
      B: {
        text: "擒拿(战斗)",
        apply(s) {
          if (Math.random() < 0.6) {
            s.resources.silver = (s.resources.silver || 0) + 300;
            s.resources.exp = (s.resources.exp || 0) + 30;
            s.__microMsg = "擒下密探，搜出300银两和密信。";
          } else {
            s.__microMsg = "密探武艺高强，挣脱逃走了。";
          }
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "你装作没看见。"; return s; },
      },
    },
  },
  {
    id: "adventure_01",
    type: "奇遇",
    name: "山洞探险",
    desc: "暴雨骤至，你躲进路边山洞。火光映照下，洞壁上隐隐现出兵器刻痕——这里曾是某位前辈的练功密室！",
    choices: {
      A: {
        text: "深入(+装备)",
        apply(s) {
          s.equipment.push({
            id: "cave_" + Date.now(),
            name: "玄铁护腕",
            quality: "rare",
            level: 1,
            owner: "未穿戴",
            stat: "防+30",
            fixed_affixes: [{ type: "def", value: 30, label: "防+30" }],
            random_affixes: [],
          });
          s.__microMsg = "洞中获得装备【玄铁护腕】！";
          return s;
        },
      },
      B: {
        text: "谨慎搜索(+银两)",
        apply(s) {
          s.resources.silver = (s.resources.silver || 0) + 400;
          s.__microMsg = "仔细搜索，找到400银两。";
          return s;
        },
      },
      C: {
        text: "离开",
        apply(s) { s.__microMsg = "雨势渐小，你继续赶路。"; return s; },
      },
    },
  },
  {
    id: "taoist_01",
    type: "道士",
    name: "云游道人",
    desc: "松树下，一白须老道盘膝而坐，面前摆着龟甲铜钱。他睁眼笑道：'贫道观施主印堂发亮，可要算上一卦？'",
    choices: {
      A: {
        text: "求卦(+buff 5场)",
        apply(s) {
          s.microDecisions.activeBuff = {
            type: "taoist_blessing",
            battlesLeft: 5,
            atkBonus: 10,
          };
          s.__microMsg = "道人画符念咒，全队攻击+10，持续5场战斗。";
          return s;
        },
      },
      B: {
        text: "捐赠(-200银)",
        apply(s) {
          if (s.resources.silver < 200) { s.__microMsg = "银两不足，道人笑笑不以为意。"; return s; }
          s.resources.silver -= 200;
          if (!s.rep) s.rep = { level: 1, points: 0, shopPurchases: {} };
          s.rep.points = (s.rep.points || 0) + 5;
          s.__microMsg = "道人颔首，聚义声望+5。";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "你抱拳谢过，继续赶路。"; return s; },
      },
    },
  },
  {
    id: "gambler_01",
    type: "赌徒",
    name: "街头赌局",
    desc: "市集路口，一赤膊大汉摆着骰盅：'押大押小，买定离手！好汉不来试试手气？'围观者阵阵喝彩。",
    choices: {
      A: {
        text: "下注(50%赢)",
        apply(s) {
          if (s.resources.silver < 200) { s.__microMsg = "兜里没银两，赌徒嗤笑一声。"; return s; }
          if (Math.random() < 0.5) {
            s.resources.silver += 600;
            s.__microMsg = "赢了！骰子点数正合你心意，净赚600银两。";
          } else {
            s.resources.silver -= 200;
            s.__microMsg = "输了……200银两打了水漂。";
          }
          return s;
        },
      },
      B: {
        text: "劝阻(+声望)",
        apply(s) {
          if (!s.rep) s.rep = { level: 1, points: 0, shopPurchases: {} };
          s.rep.points = (s.rep.points || 0) + 15;
          s.__microMsg = "你一番劝说，围观者散去，聚义声望+15。";
          return s;
        },
      },
      C: {
        text: "举报(+银两)",
        apply(s) {
          s.resources.silver = (s.resources.silver || 0) + 300;
          s.__microMsg = "向官府举报赌局，获得300银两赏金。";
          return s;
        },
      },
    },
  },
  {
    id: "hunter_01",
    type: "猎户",
    name: "山中猎人",
    desc: "山路上，一猎户正扛着刚打的野猪下山，猪血滴滴答答洒了一路。他咧嘴一笑：'好汉要买点野味不？这肉鲜得很！'",
    choices: {
      A: {
        text: "买兽肉(-300银)",
        apply(s) {
          if (s.resources.silver < 300) { s.__microMsg = "银两不多，猎户惋惜地摇头走了。"; return s; }
          s.resources.silver -= 300;
          s.petFood = (s.petFood || 0) + 5;
          s.__microMsg = "买到新鲜兽肉，灵兽食粮+5。";
          return s;
        },
      },
      B: {
        text: "同行(+宠物经验)",
        apply(s) {
          s.petFood = (s.petFood || 0) + 3;
          s.__microMsg = "与猎户同行一段，灵兽也分得一些肉食，食粮+3。";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "赶路要紧，你匆匆走过。"; return s; },
      },
    },
  },
  {
    id: "storyteller_01",
    type: "说书人",
    name: "江湖说书",
    desc: "茶摊前，一老者敲响醒木：'上回说到，武二郎景阳冈上拳毙猛虎……'茶客们听得目不转睛。",
    choices: {
      A: {
        text: "听书(+将魂)",
        apply(s) {
          s.resources.heroSoul = (s.resources.heroSoul || 0) + 10;
          s.__microMsg = "听得热血沸腾，英雄气概+10将魂。";
          return s;
        },
      },
      B: {
        text: "打赏(-100银)",
        apply(s) {
          if (s.resources.silver < 100) { s.__microMsg = "摸摸口袋，还是算了。"; return s; }
          s.resources.silver -= 100;
          if (!s.rep) s.rep = { level: 1, points: 0, shopPurchases: {} };
          s.rep.points = (s.rep.points || 0) + 5;
          s.__microMsg = "说书人抱拳谢赏，聚义声望+5。";
          return s;
        },
      },
      C: {
        text: "离开",
        apply(s) { s.__microMsg = "茶未喝完，你起身离去。"; return s; },
      },
    },
  },
  {
    id: "blacksmith_01",
    type: "铁匠",
    name: "游方铁匠",
    desc: "村口大槐树下，一铁匠燃起炉火，叮叮当当敲打着一柄朴刀。见你注视，他停锤一笑：'好汉，要打家伙不？'",
    choices: {
      A: {
        text: "修装备(免费修1件)",
        apply(s) {
          s.inventory.enhanceStone = (s.inventory.enhanceStone || 0) + 1;
          s.__microMsg = "铁匠帮你修整了装备，还送了一块强化石。";
          return s;
        },
      },
      B: {
        text: "买强化石(-400银)",
        apply(s) {
          if (s.resources.silver < 400) { s.__microMsg = "银两不够，铁匠摆摆手继续打铁。"; return s; }
          s.resources.silver -= 400;
          s.inventory.enhanceStone = (s.inventory.enhanceStone || 0) + 1;
          s.__microMsg = "买到一块上等强化石！";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "叮当声中你默默走过。"; return s; },
      },
    },
  },
  {
    id: "doctor_01",
    type: "郎中",
    name: "江湖郎中",
    desc: "草棚下，一老郎中正在捣药，药香扑鼻。墙上挂着'妙手回春'匾额，桌案上摊开一本泛黄的《金匮要略》。",
    choices: {
      A: {
        text: "求药(+体力30)",
        apply(s) {
          s.resources.stamina = Math.min(120, (s.resources.stamina || 0) + 30);
          s.__microMsg = "郎中赠你三粒补气丹，体力+30。";
          return s;
        },
      },
      B: {
        text: "学医(+永久生命1%)",
        apply(s) {
          s.team = s.team.map(function(h) { return { ...h, hp: Math.floor(h.hp * 1.01) }; });
          s.__microMsg = "虚心请教医术，全队生命永久+1%。";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "俗务缠身，你匆匆走过。"; return s; },
      },
    },
  },
  {
    id: "messenger_01",
    type: "信使",
    name: "梁山信使",
    desc: "一匹快马绝尘而来，马上大汉翻身下马递上书信：'梁山聚义厅有令，请好汉过目！'信封上盖着鲜红的聚义大印。",
    choices: {
      A: {
        text: "接任务(+银两)",
        apply(s) {
          s.resources.silver = (s.resources.silver || 0) + 500;
          s.__microMsg = "接取梁山下发的紧急任务，获得500银两。";
          return s;
        },
      },
      B: {
        text: "回信(+声望)",
        apply(s) {
          if (!s.rep) s.rep = { level: 1, points: 0, shopPurchases: {} };
          s.rep.points = (s.rep.points || 0) + 20;
          s.__microMsg = "提笔回信，言辞恳切，聚义声望+20。";
          return s;
        },
      },
      C: {
        text: "无视",
        apply(s) { s.__microMsg = "军务繁忙，改日再回信。"; return s; },
      },
    },
  },
];

// ---- 导出 API ----

export function getMicroEvents() {
  return MICRO_EVENTS;
}

export function shouldTrigger(state) {
  const now = Date.now();
  const md = state.microDecisions || {};
  const lastTrigger = md.lastTriggerAt || 0;
  if (now - lastTrigger < 30 * 60 * 1000) return false;
  return Math.random() < 0.15;
}

export function triggerEvent(state) {
  const events = getMicroEvents();
  const event = events[Math.floor(Math.random() * events.length)];
  const ns = normalizeState(state);
  ns.microDecisions = { ...ns.microDecisions, lastTriggerAt: Date.now() };
  return { event, state: ns };
}

export function applyChoice(state, eventId, choice) {
  const events = getMicroEvents();
  const event = events.find(function(e) { return e.id === eventId; });
  if (!event) return null;
  const choiceObj = event.choices[choice];
  if (!choiceObj) return null;

  // 深拷贝，安全修改
  const s = JSON.parse(JSON.stringify(state));
  s.__microMsg = "";

  const result = choiceObj.apply(s);
  if (!result) return null;

  // 记录选择历史
  if (!result.microDecisions) result.microDecisions = { lastTriggerAt: 0, history: [] };
  result.microDecisions.history = [
    ...(result.microDecisions.history || []),
    { eventId: eventId, choice: choice, time: Date.now() },
  ];

  return result;
}
