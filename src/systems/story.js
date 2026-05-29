// 水浒好汉传 — 剧情章节系统
// 每5关触发一段水浒原著改编剧情，共10个章节

export const STORY_TRIGGER_STAGES = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45];

const STORY_CHAPTERS = {
  1: {
    id: 1,
    title: "第一回 · 洪太尉误走妖魔",
    narrative: [
      "仁宗嘉祐三年，瘟疫盛行。天子命太尉洪信前往江西龙虎山，宣请张天师祈禳瘟疫。",
      "洪太尉游山之时，闯入伏魔之殿，见石碑后凿着「遇洪而开」四字，执意命人掘开。",
      "一声响亮，黑气冲天，化作百十道金光，四散而去。此乃三十六员天罡星、七十二座地煞星，降临凡间。",
      "乱自上作，官逼民反。天下英雄，从此聚义梁山！",
    ],
    reward: { silver: 500, items: ["英雄碎片"] },
  },
  5: {
    id: 2,
    title: "第二回 · 鲁提辖拳打镇关西",
    narrative: [
      "渭州经略府提辖官鲁达，与史进、李忠在酒楼饮酒，听得隔壁阁子里有人啼哭。",
      "原是金氏父女遭「镇关西」郑屠虚钱实契强占，反被追讨典身钱，无处申冤。",
      "鲁达怒发冲冠，第二日前往状元桥下，三拳打死郑屠户，为民除害。",
      "从此削发为僧，法号智深——江湖人称「花和尚」鲁智深。",
    ],
    reward: { silver: 2000, items: ["英雄碎片"] },
  },
  10: {
    id: 3,
    title: "第三回 · 林教头风雪山神庙",
    narrative: [
      "东京八十万禁军枪棒教头林冲，因高俅父子陷害，刺配沧州道。",
      "风雪之夜，林冲在草料场听得陆谦等人密谋，怒火中烧，长枪一挥——",
      "杀仇人、上梁山！豹子头林冲，此去再无回头路。",
      "前方强敌将至，好汉需早做准备！",
    ],
    reward: { silver: 3000, items: ["英雄碎片", "英雄碎片"] },
  },
  15: {
    id: 4,
    title: "第四回 · 景阳冈武松打虎",
    narrative: [
      "武松回清河县探望兄长，途经阳谷县景阳冈，见酒店门前树立「三碗不过冈」招旗。",
      "武松连饮十八碗，不顾酒家劝阻，独自过冈。那山中猛虎早已伤人无数。",
      "月照松林，狂风骤起，吊睛白额大虫从乱树背后扑出——武松酒意化作神力，赤手空拳将大虫打得七窍流血而亡。",
    ],
    reward: { silver: 4000, items: ["英雄碎片", "附魔石(攻)"] },
  },
  20: {
    id: 5,
    title: "第五回 · 宋公明怒杀阎婆惜",
    narrative: [
      "郓城县押司宋江，为人仗义疏财，江湖人称「及时雨」。",
      "谁料外室阎婆惜发现宋江与梁山晁盖书信往来，以此要挟，扬言告官。",
      "宋江忍无可忍，一怒之下杀了阎婆惜，从此流落江湖，最终被逼上梁山。",
      "正所谓「身在公门非本意，一心只向水泊中」。",
    ],
    reward: { silver: 5000, items: ["英雄碎片", "英雄碎片"] },
  },
  25: {
    id: 6,
    title: "第六回 · 智取生辰纲",
    narrative: [
      "大名府梁中书为岳父蔡京备下十万贯金珠宝贝，差杨志押送生辰纲上京。",
      "晁盖、吴用、公孙胜、刘唐、阮氏三雄等七人，在黄泥冈设下巧计。",
      "吴用以「探囊取物」之智，在酒中下了蒙汗药，无声无息取走了十万贯金银。",
      "杨志醒来，见财宝尽失，长叹一声，只得转身投奔二龙山落草。",
    ],
    reward: { silver: 6000, items: ["英雄碎片", "附魔石(防)"] },
  },
  30: {
    id: 7,
    title: "第七回 · 梁山泊英雄排座次",
    narrative: [
      "晁盖曾头市中箭身亡，宋江请卢俊义上山，二人共同统领梁山。",
      "一百零八位好汉齐聚忠义堂前，石碣碑文现出三十六天罡、七十二地煞名号。",
      "忠义堂上排座次，断金亭内盟誓言。宋江曰：「替天行道，保境安民。」",
      "自此，水泊梁山声威大震，四方豪杰来投，天下震动。",
    ],
    reward: { silver: 8000, items: ["英雄碎片", "英雄碎片", "英雄碎片"] },
  },
  35: {
    id: 8,
    title: "第八回 · 三打祝家庄",
    narrative: [
      "梁山人马三打祝家庄，初战不利，杨林、黄信被擒。",
      "孙立献计，带领解珍、解宝等人假意投靠祝家庄教师栾廷玉，里应外合。",
      "第三战，梁山内外夹攻，攻破祝家庄。祝氏三杰尽皆战死，栾廷玉不知所踪。",
      "宋江收取祝家庄粮米五十万石，梁山大寨更加兴盛。",
    ],
    reward: { silver: 10000, items: ["英雄碎片", "英雄碎片", "附魔石(速)"] },
  },
  40: {
    id: 9,
    title: "第九回 · 大破连环马",
    narrative: [
      "高太尉大兴三路兵，派呼延灼率连环甲马征讨梁山。三千铁骑排成阵势，梁山好汉无从抵挡。",
      "汤隆献计，举荐表兄徐宁的钩镰枪法可破连环马。时迁巧施妙手，盗走徐宁祖传雁翎圈金甲。",
      "徐宁追甲上山，被汤隆说服入伙。传授钩镰枪法后，梁山步兵大破连环马阵，呼延灼兵败归降。",
    ],
    reward: { silver: 12000, items: ["英雄碎片", "英雄碎片", "英雄碎片", "英雄碎片"] },
  },
  45: {
    id: 10,
    title: "第十回 · 聚义厅前盟誓约",
    narrative: [
      "梁山好汉两赢童贯、三败高俅，声威震动天下。",
      "宋江在忠义堂上对众好汉道：「我等一百八人，上符天数，下合人心。自此之后，各无异心，死生相托，患难相扶。」",
      "众人歃血为盟，朝天一拜。梁山大寨之中，再无二心之人。",
      "天罡地煞齐聚义，从此水泊梁山名扬四海。英雄之路，尚未走完——",
    ],
    reward: { silver: 15000, items: ["英雄碎片", "英雄碎片", "附魔石(攻)", "附魔石(防)"] },
  },
};

/** 获取指定关卡触发的剧情章节 */
export function getStoryChapter(stageNum) {
  return STORY_CHAPTERS[stageNum] || null;
}

/** 判断指定关卡是否触发剧情 */
export function isStoryTrigger(stageNum) {
  return STORY_TRIGGER_STAGES.includes(stageNum);
}

/** 检查剧情是否已读 */
export function isStoryRead(state, chapterId) {
  const story = state.story || {};
  return (story.read || []).includes(chapterId);
}

/** 标记剧情为已读，返回新 state（纯函数） */
export function markStoryRead(state, chapterId) {
  const story = state.story || { read: [], currentChapter: null };
  const read = [...new Set([...story.read, chapterId])];
  return { ...state, story: { ...story, read, currentChapter: chapterId } };
}

/** 获取下一个可触发的剧情（返回触发关卡号，没有则返回null） */
export function getNextStoryStage(state) {
  const read = state.story?.read || [];
  for (const stage of STORY_TRIGGER_STAGES) {
    const chapter = STORY_CHAPTERS[stage];
    if (chapter && !read.includes(chapter.id)) {
      return stage;
    }
  }
  return null;
}

/** 获取剧情列表概要 */
export function getStoryList(state) {
  const read = state.story?.read || [];
  return STORY_TRIGGER_STAGES.map(stage => {
    const ch = STORY_CHAPTERS[stage];
    return {
      stage,
      id: ch.id,
      title: ch.title,
      read: read.includes(ch.id),
    };
  });
}

/** 应用剧情奖励到 state（纯函数） */
export function applyStoryReward(state, stageNum) {
  const chapter = STORY_CHAPTERS[stageNum];
  if (!chapter || !chapter.reward) return state;

  const s = {
    ...state,
    resources: { ...state.resources },
    inventory: { ...state.inventory, enchantStones: { ...state.inventory?.enchantStones } },
  };
  if (chapter.reward.silver) {
    s.resources.silver = (s.resources.silver || 0) + chapter.reward.silver;
  }
  if (chapter.reward.heroSoul) {
    s.resources.heroSoul = (s.resources.heroSoul || 0) + chapter.reward.heroSoul;
  }
  if (chapter.reward.items) {
    for (const item of chapter.reward.items) {
      if (item === "英雄碎片") {
        s.inventory.fragmentPack = (s.inventory.fragmentPack || 0) + 1;
      } else if (item.startsWith("附魔石")) {
        const stoneType = item.includes("攻") ? "atk" : item.includes("防") ? "def" : "spd";
        s.inventory.enchantStones[stoneType] = (s.inventory.enchantStones[stoneType] || 0) + 1;
      }
    }
  }
  return s;
}

// ============================================================
// AVG 战斗选择系统（GDD Ch4.2.4）— 章节通关后分支选择
// ============================================================

const AVG_CHOICES = {
  2: {
    title: "第二回 · 鲁提辖拳打镇关西",
    options: [
      { id: "ch2_a", label: "劝鲁达手下留情", desc: "三拳足以教训郑屠，留他性命——日后自有官府处置", recruit: 20, liangshan: 0, titian: 0, rewards: { silver: 500 } },
      { id: "ch2_b", label: "支持鲁达痛打恶霸", desc: "这等恶徒死有余辜！为民除害，方显英雄本色", recruit: 0, liangshan: 20, titian: 0, rewards: { heroSoul: 1 } },
    ],
  },
  3: {
    title: "第三回 · 林教头风雪山神庙",
    options: [
      { id: "ch3_a", label: "劝林冲忍辱负重", desc: "暂且忍耐，待日后重审冤案——留得青山在", recruit: 25, liangshan: 0, titian: 0, rewards: { silver: 800 } },
      { id: "ch3_b", label: "助林冲手刃仇敌", desc: "有仇不报非君子！杀了陆谦，从此再无回头路", recruit: 0, liangshan: 20, titian: 5, rewards: { heroSoul: 1, enchantStones: { atk: 1 } } },
    ],
  },
  4: {
    title: "第四回 · 景阳冈武松打虎",
    options: [
      { id: "ch4_a", label: "劝武松投奔官府", desc: "打死猛虎，理应领赏——在阳谷县做个都头", recruit: 20, liangshan: 0, titian: 0, rewards: { silver: 1000 } },
      { id: "ch4_b", label: "邀武松同上梁山", desc: "官府黑暗，不如去梁山泊大碗喝酒、论秤分金银！", recruit: 0, liangshan: 25, titian: 5, rewards: { fragmentPack: 1 } },
    ],
  },
  5: {
    title: "第五回 · 宋公明怒杀阎婆惜",
    options: [
      { id: "ch5_a", label: "劝宋江投案自首", desc: "一人做事一人当，投案或有转机——不失忠义之名", recruit: 20, liangshan: 0, titian: 5, rewards: { silver: 1200 } },
      { id: "ch5_b", label: "助宋江远走高飞", desc: "官府岂会公正？快走！兄弟们在梁山等你", recruit: 0, liangshan: 25, titian: 0, rewards: { fragmentPack: 1 } },
    ],
  },
  6: {
    title: "第六回 · 智取生辰纲",
    options: [
      { id: "ch6_a", label: "分财济贫散于乡里", desc: "劫富济贫，方是替天行道——分与穷苦百姓", recruit: 10, liangshan: 0, titian: 20, rewards: { silver: 1500 } },
      { id: "ch6_b", label: "将财宝全数带上山", desc: "这么多金银，正好充作山寨军饷！壮大梁山", recruit: 0, liangshan: 25, titian: 0, rewards: { silver: 3000, fragmentPack: 1 } },
    ],
  },
  7: {
    title: "第七回 · 梁山泊英雄排座次",
    options: [
      { id: "ch7_a", label: "主张接受招安", desc: "只待朝廷招安，兄弟们便可洗脱草寇之名，报效国家", recruit: 30, liangshan: 0, titian: 0, rewards: { silver: 2000 } },
      { id: "ch7_b", label: "主张梁山自立", desc: "死生相托，患难相扶！梁山便是我们的天下", recruit: 0, liangshan: 30, titian: 0, rewards: { fragmentPack: 2 } },
      { id: "ch7_c", label: "主张替天行道", desc: "不图招安，不图霸业——只求问心无愧，护一方百姓", recruit: 0, liangshan: 0, titian: 30, rewards: { heroSoul: 2 } },
    ],
  },
  8: {
    title: "第八回 · 三打祝家庄",
    subChoices: [
      {
        id: "ch8_1",
        label: "祝家庄投降之议",
        options: [
          { id: "ch8_1a", label: "接受祝家庄投降", desc: "纳降可免生灵涂炭，收编降兵充实梁山实力", recruit: 15, liangshan: 0, titian: 10, rewards: { silver: 3000 } },
          { id: "ch8_1b", label: "踏平祝家庄", desc: "斩草除根，震慑四方！梁山之威不可犯", recruit: 0, liangshan: 20, titian: 0, rewards: { fragmentPack: 1 } },
        ],
      },
      {
        id: "ch8_2",
        label: "如何处置降兵俘虏",
        options: [
          { id: "ch8_2a", label: "释放俘虏各归乡里", desc: "上苍有好生之德——放他们回家种田", recruit: 10, liangshan: 0, titian: 15, rewards: { silver: 1500 } },
          { id: "ch8_2b", label: "收编降兵入伙", desc: "愿降者上山，壮我梁山声势！不愿者再放不迟", recruit: 0, liangshan: 20, titian: 0, rewards: { heroSoul: 2 } },
        ],
      },
      {
        id: "ch8_3",
        label: "祝家庄钱粮如何分配",
        options: [
          { id: "ch8_3a", label: "分粮于民赈济一方", desc: "取出三成钱粮分与周边百姓——民心所向", recruit: 5, liangshan: 0, titian: 20, rewards: { silver: 1000, fragmentPack: 1 } },
          { id: "ch8_3b", label: "屯粮山寨以备后用", desc: "五十万石粮米尽数运回梁山！军粮充足", recruit: 0, liangshan: 25, titian: 0, rewards: { silver: 5000 } },
        ],
      },
    ],
  },
};

/** 根据已通关章节获取对应的 AVG 选择数据 */
export function triggerAvgChoice(state, chapterId) {
  const choices = state.avgChoices || [];
  const chapterData = AVG_CHOICES[chapterId];
  if (!chapterData) return null;

  // 多选择章节（如第8章）
  if (chapterData.subChoices) {
    for (const sub of chapterData.subChoices) {
      const anySelected = sub.options.some(opt => choices.some(c => c.choiceId === opt.id));
      if (!anySelected) {
        return {
          chapterId,
          title: chapterData.title,
          subLabel: sub.label,
          options: sub.options.map(opt => ({ id: opt.id, label: opt.label, desc: opt.desc })),
        };
      }
    }
    return null;
  }

  // 单次选择章节
  const anySelected = chapterData.options.some(opt => choices.some(c => c.choiceId === opt.id));
  if (anySelected) return null;

  return {
    chapterId,
    title: chapterData.title,
    options: chapterData.options.map(opt => ({ id: opt.id, label: opt.label, desc: opt.desc })),
    subLabel: null,
  };
}

/** 应用 AVG 选择后果 — 更新 endingWeights + 即时奖励（纯函数） */
export function applyAvgChoice(state, choiceId) {
  // 查找选项
  let found = null;
  for (const [chId, data] of Object.entries(AVG_CHOICES)) {
    if (data.subChoices) {
      for (const sub of data.subChoices) {
        const opt = sub.options.find(o => o.id === choiceId);
        if (opt) { found = { ...opt, _chapter: Number(chId) }; break; }
      }
    } else {
      const opt = data.options.find(o => o.id === choiceId);
      if (opt) { found = { ...opt, _chapter: Number(chId) }; break; }
    }
    if (found) break;
  }
  if (!found) return state;

  // 已选择过则跳过
  const choices = state.avgChoices || [];
  if (choices.some(c => c.choiceId === choiceId)) return state;

  // 更新 endingWeights
  const weights = { ...state.endingWeights };
  if (found.recruit) weights.recruit = (weights.recruit || 0) + found.recruit;
  if (found.liangshan) weights.liangshan = (weights.liangshan || 0) + found.liangshan;
  if (found.titian) weights.titian = (weights.titian || 0) + found.titian;

  // 应用即时奖励
  let s = { ...state };
  if (found.rewards) {
    const r = found.rewards;
    if (r.silver) {
      s = { ...s, resources: { ...s.resources, silver: (s.resources.silver || 0) + r.silver } };
    }
    if (r.heroSoul) {
      s = { ...s, resources: { ...s.resources, heroSoul: (s.resources.heroSoul || 0) + r.heroSoul } };
    }
    if (r.fragmentPack) {
      s = { ...s, inventory: { ...s.inventory, fragmentPack: (s.inventory.fragmentPack || 0) + r.fragmentPack } };
    }
    if (r.enchantStones) {
      const stones = { ...s.inventory?.enchantStones };
      for (const [type, count] of Object.entries(r.enchantStones)) {
        stones[type] = (stones[type] || 0) + count;
      }
      s = { ...s, inventory: { ...s.inventory, enchantStones: stones } };
    }
  }

  // 记录选择
  return {
    ...s,
    avgChoices: [...choices, { choiceId, chapter: found._chapter, timestamp: Date.now() }],
    endingWeights: weights,
  };
}

/** 获取已做出的 AVG 选择记录 */
export function getAvgChoices(state) {
  return state.avgChoices || [];
}

/** 获取对应关卡号应触发的 AVG 章节 ID（关卡→剧情章节映射） */
export function getChapterForStage(stage) {
  const map = { 10: 3, 20: 5, 30: 7 };
  return map[stage] || null;
}

// ============================================================
// 多结局判定系统（GDD Ch4.2.4B）
// ============================================================

const ENDING_THRESHOLDS = {
  recruit: { min: 180, lead: 50 },
  liangshan: { min: 180, lead: 50 },
};

/** 判定结局类型 */
export function checkEnding(state) {
  const w = state.endingWeights || { recruit: 100, liangshan: 100, titian: 100 };
  if (w.recruit >= ENDING_THRESHOLDS.recruit.min && w.recruit > w.liangshan + ENDING_THRESHOLDS.recruit.lead) {
    return "recruit";
  }
  if (w.liangshan >= ENDING_THRESHOLDS.liangshan.min && w.liangshan > w.recruit + ENDING_THRESHOLDS.liangshan.lead) {
    return "liangshan";
  }
  return "titian";
}

/** 获取结局名称和叙述文本 */
export function getEndingResult(state) {
  const ending = checkEnding(state);
  const endings = {
    recruit: {
      ending: "招安归朝",
      title: "招安归朝",
      narrative: [
        "宋江率梁山好汉接受朝廷招安，一百零八将尽数归顺大宋。",
        "奉旨征讨辽国、平定方腊，虽折损大半兄弟，却终究洗脱了草寇之名。",
        "这正是：「一心报国存忠义，千古英雄说到今。」",
      ],
    },
    liangshan: {
      ending: "梁山不灭",
      title: "梁山不灭",
      narrative: [
        "梁山好汉拒绝招安，坚守水泊，自成一派势力。朝廷屡次征讨，皆铩羽而归。",
        "一百零八位头领在梁山泊中歃血为盟，立誓永不分离，共建一方天地。",
        "正是：「八方共域，异姓一家。替天行道，水泊长存。」",
      ],
    },
    titian: {
      ending: "替天行道",
      title: "替天行道",
      narrative: [
        "梁山好汉既未接受招安，也非一味固守山寨。他们纵横天下，劫富济贫。",
        "江湖豪杰纷纷来投，梁山威名远播。虽无朝廷封赏，却赢得了天下民心。",
        "有道是：「不图封侯拜将，只为替天行道。从此江湖路远，英雄永不老。」",
      ],
    },
  };
  return endings[ending] || endings.titian;
}

// ============================================================
// AVG 选择后果标注（GDD 4.2.4A）— 5色标注 + 结局追溯面板
// ============================================================

const COLOR_MAP = {
  red: { name: "招安线", hex: "#f44336", css: "color:#f44336" },
  blue: { name: "梁山线", hex: "#2196F3", css: "color:#2196F3" },
  green: { name: "义气", hex: "#4CAF50", css: "color:#4CAF50" },
  gold: { name: "财富", hex: "#F59E0B", css: "color:#F59E0B" },
  purple: { name: "权力", hex: "#9C27B0", css: "color:#9C27B0" },
};

function classifyChoice(opt) {
  const { recruit: r, liangshan: l, titian: t, label } = opt;
  const silver = opt.rewards?.silver || 0;

  // 权力（紫）：征服/屠灭型选择
  if (/踏平|斩草除根|不留|灭/.test(label || "")) return "purple";

  // 财富（黄）：以屯聚财富为主
  if (/屯粮|囤积|钱粮|全数带上/.test(label || "")) return "gold";

  // 按最大权重分类
  const vals = { recruit: r || 0, liangshan: l || 0, titian: t || 0 };
  const maxKey = Object.keys(vals).reduce((a, b) => vals[a] >= vals[b] ? a : b);

  if (vals[maxKey] === 0) {
    // 权重全为0时，按奖励分类
    if (silver > 0) return "gold";
    return "purple";
  }

  const map = { recruit: "red", liangshan: "blue", titian: "green" };
  return map[maxKey] || "green";
}

/** 返回已做选择的5色标注列表 */
export function getChoiceLabels(state) {
  const choices = state.avgChoices || [];
  const result = [];
  for (const c of choices) {
    let found = null;
    for (const [chId, data] of Object.entries(AVG_CHOICES)) {
      if (data.subChoices) {
        for (const sub of data.subChoices) {
          const opt = sub.options.find(o => o.id === c.choiceId);
          if (opt) { found = { ...opt, chapter: Number(chId), subLabel: sub.label }; break; }
        }
      } else {
        const opt = data.options.find(o => o.id === c.choiceId);
        if (opt) { found = { ...opt, chapter: Number(chId), subLabel: null }; break; }
      }
      if (found) break;
    }
    if (found) {
      const color = classifyChoice(found);
      result.push({
        choiceId: c.choiceId,
        chapter: found.chapter,
        label: found.label,
        desc: found.desc,
        recruit: found.recruit || 0,
        liangshan: found.liangshan || 0,
        titian: found.titian || 0,
        color,
        colorName: COLOR_MAP[color].name,
        colorHex: COLOR_MAP[color].hex,
        colorCss: COLOR_MAP[color].css,
        subLabel: found.subLabel,
      });
    }
  }
  return result;
}

/** 生成结局追溯面板 HTML */
export function getEndingTracePanel(state) {
  const labels = getChoiceLabels(state);
  const w = state.endingWeights || { recruit: 100, liangshan: 100, titian: 100 };
  const ending = checkEnding(state);
  const endingResult = getEndingResult(state);

  const endingColorMap = { recruit: "red", liangshan: "blue", titian: "green" };
  const endingNameMap = { recruit: "招安线", liangshan: "梁山线", titian: "义气" };

  const weightBars = Object.entries(endingNameMap).map(([key, name]) => {
    const val = w[key] || 0;
    const maxVal = Math.max(w.recruit || 0, w.liangshan || 0, w.titian || 0, 1);
    const pct = Math.round(val / maxVal * 100);
    const barColor = COLOR_MAP[endingColorMap[key]].hex;
    return `<div style="margin-bottom:6px">
      <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:2px">
        <span style="color:${COLOR_MAP[endingColorMap[key]].css}">${COLOR_MAP[endingColorMap[key]].name}</span>
        <span style="color:#e2e8f0;font-weight:bold">${val}</span>
      </div>
      <div style="height:8px;background:#333;border-radius:4px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${barColor};border-radius:4px;transition:width 0.5s"></div>
      </div>
    </div>`;
  }).join("");

  const choiceRows = labels.length === 0
    ? `<p style="color:#6b7280;text-align:center;padding:20px">暂未做出任何选择，剧情尚未触发</p>`
    : labels.map(l => {
        const contribParts = [];
        if (l.recruit > 0) contribParts.push(`<span style="${COLOR_MAP.red.css}">招安+${l.recruit}</span>`);
        if (l.liangshan > 0) contribParts.push(`<span style="${COLOR_MAP.blue.css}">梁山+${l.liangshan}</span>`);
        if (l.titian > 0) contribParts.push(`<span style="${COLOR_MAP.green.css}">义气+${l.titian}</span>`);
        return `<div style="display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)">
          <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${l.colorHex};flex-shrink:0;margin-top:3px" title="${l.colorName}"></span>
          <div style="flex:1;min-width:0">
            <div style="font-size:12px;color:#e2e8f0;font-weight:bold">${l.subLabel ? `<span style="color:#888;font-weight:normal">${l.subLabel} · </span>` : ""}${l.label}</div>
            <div style="font-size:11px;color:#9ca3af;margin-top:2px">${l.desc}</div>
            <div style="font-size:10px;margin-top:3px;display:flex;gap:6px;flex-wrap:wrap">${contribParts.join("")}</div>
          </div>
          <span style="font-size:10px;color:${l.colorHex};font-weight:bold;flex-shrink:0;background:rgba(255,255,255,0.06);padding:2px 6px;border-radius:4px">${l.colorName}</span>
        </div>`;
      }).join("");

  return `<section class="panel ending-trace-panel" style="margin:6px 8px;padding:12px;background:linear-gradient(135deg,#1e1a2e,#1a1a2e);border:1px solid #78350f;border-radius:8px">
    <h3 style="color:#fbbf24;margin:0 0 10px">📖 结局追溯</h3>
    <p style="font-size:11px;color:#a78bfa;margin:0 0 4px">每条选择都在悄悄改变好汉的最终命运......</p>

    <div style="margin:10px 0;padding:8px 10px;background:rgba(0,0,0,0.2);border-radius:6px">
      <div style="font-size:12px;color:#e2e8f0;font-weight:bold;margin-bottom:8px">⚖️ 当前结局权重</div>
      ${weightBars}
    </div>

    <div style="margin:10px 0;padding:8px 10px;background:rgba(251,191,36,0.08);border:1px dashed #fbbf24;border-radius:6px">
      <span style="font-size:12px;color:#fbbf24;font-weight:bold">🏁 当前倾向结局：${endingResult.title}</span>
      <p style="font-size:11px;color:#a78bfa;margin:4px 0 0">${endingResult.narrative[0]}</p>
    </div>

    <div style="font-size:12px;color:#fbbf24;font-weight:bold;margin:12px 0 6px">📜 已做选择 (${labels.length})</div>
    <div style="max-height:360px;overflow-y:auto">${choiceRows}</div>
  </section>`;
}

if (typeof window !== "undefined") {
  window.ShuihuGame = window.ShuihuGame || {};
  window.ShuihuGame.storySystem = { getStoryChapter, isStoryTrigger, isStoryRead, markStoryRead, getNextStoryStage, getStoryList, applyStoryReward, triggerAvgChoice, applyAvgChoice, getAvgChoices, getChapterForStage, checkEnding, getEndingResult, getChoiceLabels, getEndingTracePanel };
}
