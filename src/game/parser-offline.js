// src/game/parser-offline.js — 离线自然语言解析器
// 05-AI-PROMPTS §6.1 算法：规范化 → 分句 → 识别动词 → 匹配别名 → 识别否定词
import { PKG_ALIASES, GROUP_ALIASES, TRADE_ALIASES, NUM_WORDS, ACTION_WORDS, POLICY_WORDS, EMERGENCY_WORDS, CONCRETE_PATTERN, NEGATION_WORDS } from './data/aliases.js';
import { TRADES } from './data/trades.js';
import { getActiveEvent, eventById } from './events.js';

// 规范化：转半角、去空格和语气词、中文数字转阿拉伯数字
function normalize(text) {
  let s = text.normalize('NFKC').replace(/,/g, '，').replace(/;/g, '；')
    .replace(/\s+/g, '')
    .replace(/[啊吧呢嘛哈]$/g, '');
  // 保护固定搭配和时间词，不转其中的"一"
  const protectedPatterns = [
    /放一放/g, /缓一缓/g, /等一等/g, /看一看/g, /试一试/g, /想一想/g,
    /一周/g, /一天/g, /一个月/g, /一年/g, /一小时/g, /一分钟/g,
    /第一个/g, /第二个/g, /第三个/g,
    /快一点/g, /慢一点/g,   // 不保护的话会变成"快1点"，速度指令就认不出来了
  ];
  const placeholders = [];
  for (const p of protectedPatterns) {
    s = s.replace(p, (m) => { placeholders.push(m); return `__P${placeholders.length - 1}__`; });
  }
  // 中文数字转阿拉伯数字：先处理"十X""X十"组合，再转单个数字
  s = s.replace(/([一二两三四五六七八九])十([一二两三四五六七八九])/g, (m, a, b) => String(NUM_WORDS[a] * 10 + NUM_WORDS[b]));
  s = s.replace(/十([一二两三四五六七八九])/g, (m, a) => String(10 + NUM_WORDS[a]));
  s = s.replace(/([一二两三四五六七八九])十/g, (m, a) => String(NUM_WORDS[a] * 10));
  s = s.replace(/十/g, '10');
  for (const [word, n] of Object.entries(NUM_WORDS)) {
    if (n > 0) s = s.replace(new RegExp(word, 'g'), String(n));
  }
  // 恢复占位符
  for (let i = 0; i < placeholders.length; i++) {
    s = s.replace(`__P${i}__`, placeholders[i]);
  }
  return s;
}

// 反规范化：把阿拉伯数字转回中文数字（用于事件选项匹配）
function denormalize(text) {
  let s = text;
  // 先处理"十X""X十"组合
  s = s.replace(/(\d)0(\d)/g, (m, a, b) => NUM_WORDS[a] + '十' + NUM_WORDS[b]);
  s = s.replace(/1(\d)/g, (m, a) => '十' + NUM_WORDS[a]);
  s = s.replace(/(\d)0/g, (m, a) => NUM_WORDS[a] + '十');
  s = s.replace(/10/g, '十');
  // 再转单个数字
  const numToWord = { '1': '一', '2': '二', '3': '三', '4': '四', '5': '五', '6': '六', '7': '七', '8': '八', '9': '九' };
  for (const [digit, word] of Object.entries(numToWord)) {
    s = s.replace(new RegExp(digit, 'g'), word);
  }
  return s;
}

// 分句：按"，。；、和然后再并且"切分。"和"只在两个工程包别名之间时，作为并列处理。
function splitSentences(text) {
  // 先保护"和"连接两个包别名的情况
  const pkgAliases = Object.values(PKG_ALIASES).flat();
  const protectedAnd = [];
  let s = text;
  for (const a1 of pkgAliases) {
    for (const a2 of pkgAliases) {
      if (a1 !== a2) {
        const pattern = new RegExp(`${a1}和${a2}`, 'g');
        s = s.replace(pattern, (m) => { protectedAnd.push(m); return `__A${protectedAnd.length - 1}__`; });
      }
    }
  }
  const parts = s.split(/[，。；、]|然后再|并且|和(?![^，。；、]*$)/).filter((p) => p.length > 0);
  // 恢复占位符
  return parts.map((p) => {
    for (let i = 0; i < protectedAnd.length; i++) {
      p = p.replace(`__A${i}__`, protectedAnd[i]);
    }
    return p;
  });
}

// 找包号：别名 → Pxx
function findPkg(s) {
  for (const [pkg, aliases] of Object.entries(PKG_ALIASES)) {
    for (const a of aliases) {
      if (s.includes(a)) return pkg;
    }
  }
  return null;
}

// 找组别名：展开成多个包
function findGroup(s) {
  for (const [word, pkgs] of Object.entries(GROUP_ALIASES)) {
    if (s.includes(word)) return pkgs;
  }
  return null;
}

// 找工种
function findTrade(s) {
  for (const [trade, aliases] of Object.entries(TRADE_ALIASES)) {
    for (const a of aliases) {
      if (s.includes(a)) return trade;
    }
  }
  return null;
}

// 找数字
function findNum(s, defaultN = 2) {
  const m = s.match(/(\d+)/);
  if (m) return Number(m[1]);
  for (const [word, n] of Object.entries(NUM_WORDS)) {
    if (s.includes(word)) return n === -1 ? 'all' : n;
  }
  return defaultN;
}

// 找动作
function findAction(s, words) {
  for (const w of words) {
    if (s.includes(w)) return true;
  }
  return false;
}

// 识别否定词
function hasNegation(s) {
  return NEGATION_WORDS.some((w) => s.startsWith(w) || s.includes(w));
}

// 事件选项匹配（Jaccard 字符二元组重叠度）
// event.options 的顺序是界面上的显示顺序（规则层会轮换）："第一个/第二个"和"选 A/选 B"都按显示顺序解析，
// 玩家看到第一个按钮写着 B，说"选 A"选中的就是它。选项的键只用于程序内部，不对玩家显示。
function matchPlace(text, event) {
  // 按位置或字母：字母是界面上的位置标记（A = 第一个按钮），不是选项的键
  const direct = text.match(/^选?([ABC])$/i);
  if (direct) return event.options['ABC'.indexOf(direct[1].toUpperCase())]?.key || null;
  const ordinal = { '第一个': 0, '第二个': 1, '第三个': 2, '第1个': 0, '第2个': 1, '第3个': 2, '前面那个': 0, '最后那个': -1 };
  for (const [word, idx] of Object.entries(ordinal)) {
    if (text.includes(word)) {
      const i = idx === -1 ? event.options.length - 1 : idx;
      return event.options[i]?.key || null;
    }
  }
  return null;
}

// 按数字选：输入里的数字落在某个选项的数值范围内（或等于某个选项里的数）就选它。
// 滑块题的选项带 range（闭区间），选择题只有文字里的数。
function pickByNumber(text, options) {
  const numbers = [...text.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  if (!numbers.length) return null;
  for (const n of numbers) {
    const ranged = options.find((opt) => Array.isArray(opt.range) && n >= opt.range[0] && n <= opt.range[1]);
    if (ranged) return ranged.key;
  }
  for (const n of numbers) {
    const exact = options.find((opt) => !Array.isArray(opt.range) && (opt.label.match(/\d+(?:\.\d+)?/g) || []).some((v) => Number(v) === n));
    if (exact) return exact.key;
  }
  return null;
}

function matchEventOption(text, event) {
  if (!event || !event.options) return null;
  const place = matchPlace(text, event);
  if (place) return place;
  // 完整选项文字：玩家照着按钮上的字说，必须选中那个按钮
  const whole = event.options.find((opt) => text.includes(opt.label));
  if (whole) return whole.key;
  // 数字：数值选项（"2400 千克""约 40°""6–8 台"）共享单位词，按关键词匹配会选到排在前面的那个
  const number = pickByNumber(text, event.options);
  if (number) return number;
  // 关键词匹配：句子包含选项 label 的关键词。
  // 只用"能区分选项"的词：三个选项都有的词（单位、开头几个字）不能用来选。
  const keywordsOf = (opt) => opt.label.split(/[：:，、\s]+/).filter((w) => w.length >= 1);
  for (const opt of event.options) {
    for (const kw of keywordsOf(opt)) {
      const shared = event.options.filter((other) => keywordsOf(other).includes(kw)).length;
      if (shared === 1 && text.includes(kw)) return opt.key;
    }
  }
  // 共同词匹配：句子和选项 label 有共同的词（长度 >= 2）
  const denormText = denormalize(text);
  for (const opt of event.options) {
    // 按分隔符 split，再按 2 字滑动窗口提取子串
    const segments = opt.label.split(/[：:，、\s]+/).filter((w) => w.length >= 2);
    const words = new Set();
    for (const seg of segments) {
      words.add(seg);
      for (let i = 0; i < seg.length - 1; i++) words.add(seg.slice(i, i + 2));
    }
    for (const w of words) {
      if (denormText.includes(w)) return opt.key;
    }
  }
  // Jaccard 字符二元组
  const bigrams = (s) => {
    const set = new Set();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const textBi = bigrams(denormText);
  let best = null, bestScore = 0.15;
  for (const opt of event.options) {
    const optBi = bigrams(opt.label);
    const intersection = new Set([...textBi].filter((x) => optBi.has(x)));
    const union = new Set([...textBi, ...optBi]);
    const score = intersection.size / union.size;
    if (score > bestScore) { bestScore = score; best = opt.key; }
  }
  return best;
}

// 问句优先于事件匹配和所有会改变经营状态的指令。报价按现有工种配置计算。
function inquiry(s, state) {
  if (!/[?？]|吗|么|咋|几时|多少|有几|哪天|何时|怎样|如何|能否|要不要|该不该|可不可以|能不能|是不是|有没有|请问|费用|价格|成本|报价|多少钱|划算|建议|分析|如果|假如|要是|是否|需不需要|值不值|行不行|好不好|问一下|问1下|打听|多贵|贵不贵|值吗|贵吗|咋样|有无|几台合适|几队合适|够不够|怎么样|啥时候|多少钱|想知道|几天|啥价|能招|可以招|能租|可以租|价钱|多钱/.test(s)) return null;
  const reply = clarify => ({ actions: [], speaker: 'li', reply: '', clarify, inquiry: true });
  if (/混凝土/.test(s) && /剩|库存|还有|有几/.test(s)) {
    return reply(`混凝土自动补货，库存 ${Math.ceil(state.concrete?.stock ?? 0)}，在途订单 ${state.concrete?.orders?.length ?? 0} 批。`);
  }
  const trade = findTrade(s);
  if (trade && /钱|费用|价格|成本|报价|多贵|多少万|多少钱|价钱/.test(s)) {
    const d = TRADES[trade];
    const units = s.match(/(\d+)(?:个|支|台|队|组)?(?:土方|结构|装修|装饰|塔吊|塔机|吊车)/) || s.match(/(?:队|塔吊|吊车|塔机)(?:招|租)?(\d+)/);
    const n = Number(units?.[1] || 1);
    if (n < 1 || n > d.max) return reply(`${d.name}数量范围为 1 至 ${d.max}。未下单。`);
    return reply(`${n} ${trade === 'crane' ? '台' : '个'}${d.name}进场费 ${n * d.hireCost} 万元，日费合计 ${Number((n * d.dailyCost).toFixed(2))} 万元，进场需 ${d.arriveDays} 天。仅报价，未下单。`);
  }
  if (/卡|怎么办|建议|分析|瓶颈|要不要|需要|该不该/.test(s)) {
    return { actions: [{ op: 'ask_advice' }], speaker: 'li', reply: '', clarify: null };
  }
  if (/^(李工|老陈|阿芳|黄师傅|小周|郑处长)/.test(s) && !trade && !/台风|加班|防台|发工资|混凝土|停工|选|订/.test(s)) {
    const npc = { 李工:'li', 老陈:'chen', 阿芳:'fang', 黄师傅:'huang', 小周:'zhou', 郑处长:'zheng' }[s.match(/^(李工|老陈|阿芳|黄师傅|小周|郑处长)/)[1]];
    return { actions: [{ op:'talk', npc, topic:s }], speaker:npc, reply:'', clarify:null };
  }
  return reply('这条我先不执行。可以问我“现在最卡在哪里”，或说清要办的事和数量。');
}

const declined = s => /别|不|勿|禁止|无需|暂缓|取消|停止|算了|先等等|没打算/.test(s);

// 主入口：解析玩家输入，返回 { actions, speaker, reply, clarify }
export function parseOffline(text, state) {
  const normalized = normalize(text);
  const question = inquiry(normalized, state);
  if (question) return question;
  const unchanged = { actions: [], speaker: 'li', reply: '', clarify: '收到，保持原安排，未执行变更。' };
  if ((state.events.active && declined(normalized)) || /[，。；、](?:算了|取消|不用了|先等等|不招了|不要了)[。！!]*$/.test(normalized)) return unchanged;
  // 界面上的显示顺序（规则层会轮换选项）用来解析"选 A""第二个"；
  // 数据里的选项（带 effects）用来判断所选方案是否已经包含某项应急措施。
  const activeEvent = state.events.active ? getActiveEvent(state) : null;
  const activeOptions = state.events.active ? eventById(state.events.active)?.options || null : null;

  // 有 activeEvent 时，先尝试匹配整个输入（不分句）
  if (activeEvent) {
    // 明确的"选 A""第二个"优先：不能被句子里其他词的模糊匹配盖掉（"选A。另外防台也要做"）
    const explicit = splitSentences(normalized).map((s) => matchPlace(s, activeEvent)).find(Boolean);
    const optKey = explicit || matchEventOption(normalized, activeEvent);
    if (optKey) {
      return { actions: [{ op: 'answer_event', option: optKey }], speaker: 'li', reply: '', clarify: null };
    }
  }

  const sentences = splitSentences(normalized);
  const actions = [];
  let clarify = null;

  for (const s of sentences) {
    if (declined(s)) {
      // “别加班了”只恢复正常班次。其他否定句不应逆向操作（如把“不发工资”解析成欠薪）。
      if (/^(?:经理|李工|今天|今晚|我|先|还是|大家|现在)*(?:不想|不再|不要|别|取消|停止|不用|不)(?:再|上|安排)?(?:加班|夜班|通宵)[了吧！!]*$/.test(s)) {
        actions.push({ op: 'set_policy', key: 'shift', value: 'normal' });
      } else clarify = unchanged.clarify;
      continue;
    }
    // 1. 有待处理事件时，匹配事件选项
    if (activeEvent) {
      const optKey = matchEventOption(s, activeEvent);
      if (optKey) {
        actions.push({ op: 'answer_event', option: optKey });
        continue;
      }
    }

    // 2. 应急措施
    let emergencyFound = false;
    const emergencyKeys = new Set();
    for (const [word, key] of Object.entries(EMERGENCY_WORDS)) {
      if (s.includes(word)) emergencyKeys.add(key);
    }
    for (const key of emergencyKeys) {
      if (activeOptions && actions.some((a) => a.op === 'answer_event')) {
        const chosenOpt = activeOptions.find((o) => o.key === actions[actions.length - 1].option);
        if (chosenOpt?.effects?.some((e) => e.includes(key))) { emergencyFound = true; continue; }
      }
      actions.push({ op: 'emergency', key });
      emergencyFound = true;
    }
    if (emergencyFound) continue;

    // 2b. 订混凝土（T24）。放在应急措施之后："混凝土做好保温"先被保温匹配走，不会被订料截走。
    if (CONCRETE_PATTERN.test(s)) {
      actions.push({ op: 'order_concrete' });
      continue;
    }

    // 3. 政策（含否定词）
    let policyFound = false;
    for (const [word, policy] of Object.entries(POLICY_WORDS)) {
      if (s.includes(word)) {
        if (hasNegation(s)) {
          // 否定时落到"关掉这项"的值。工资例外：默认就是按月足额，"别发工资"的意思是暂缓发放。
          const defaults = { shift: 'normal', safety: 'standard', quality: 'pass', rain: 'stop', meals: 'normal', wages: 'delay' };
          actions.push({ op: 'set_policy', key: policy.key, value: defaults[policy.key] });
        } else {
          actions.push({ op: 'set_policy', key: policy.key, value: policy.value });
        }
        policyFound = true;
        break;
      }
    }
    if (policyFound) continue;

    // 4. 数量指令
    const trade = findTrade(s);
    if (trade) {
      const toNum = s.match(/[加招减]到(\d+)/);
      if (toNum) {
        actions.push({ op: 'set_count', trade, n: Number(toNum[1]) });
        continue;
      }
      if (s.includes('加到') || s.includes('招到')) {
        const n = findNum(s);
        if (n !== 'all') { actions.push({ op: 'set_count', trade, n }); continue; }
      }
      if (s.includes('减到')) {
        const n = findNum(s);
        if (n !== 'all') { actions.push({ op: 'set_count', trade, n }); continue; }
      }
      if ((s.includes('全部') || s.includes('所有')) && findAction(s, ACTION_WORDS.dismiss)) {
        actions.push({ op: 'set_count', trade, n: 0 });
        continue;
      }
      if (trade === 'crane') {
        if (findAction(s, ACTION_WORDS.rent_crane) || findAction(s, ACTION_WORDS.hire)) {
          const n = findNum(s);
          if (n !== 'all') { actions.push({ op: 'rent_crane', n }); continue; }
        }
        if (findAction(s, ACTION_WORDS.return_crane) || findAction(s, ACTION_WORDS.dismiss)) {
          const n = findNum(s);
          if (n === 'all') actions.push({ op: 'set_count', trade: 'crane', n: 0 });
          else actions.push({ op: 'return_crane', n });
          continue;
        }
      } else {
        if (findAction(s, ACTION_WORDS.hire)) {
          const n = findNum(s);
          if (n !== 'all') { actions.push({ op: 'hire', trade, n }); continue; }
        }
        if (findAction(s, ACTION_WORDS.dismiss)) {
          const n = findNum(s);
          if (n === 'all') actions.push({ op: 'set_count', trade, n: 0 });
          else actions.push({ op: 'dismiss', trade, n });
          continue;
        }
      }
    }

    // 5. 优先级（先处理多包情况，按别名在句子中出现的顺序）。
    // "教学楼和图书馆优先"没有"都"字，但明显说了两个包；只认"都"的话第二个包会被丢掉。
    if ((s.includes('都') || s.includes('和')) && (s.includes('优先') || s.includes('先做') || s.includes('抢'))) {
      const foundPkgs = [];
      const positions = [];
      for (const [pkgId, aliases] of Object.entries(PKG_ALIASES)) {
        for (const a of aliases) {
          const idx = s.indexOf(a);
          if (idx >= 0 && !foundPkgs.includes(pkgId)) {
            foundPkgs.push(pkgId);
            positions.push(idx);
          }
        }
      }
      if (foundPkgs.length > 1) {
        // 按出现顺序排序
        const sorted = foundPkgs.map((p, i) => ({ p, idx: positions[i] })).sort((a, b) => a.idx - b.idx);
        for (const { p } of sorted) actions.push({ op: 'set_priority', pkg: p, level: 'high' });
        continue;
      }
    }
    const pkg = findPkg(s);
    const group = findGroup(s);
    if (pkg || group) {
      const pkgs = group || [pkg];
      if (findAction(s, ACTION_WORDS.set_priority_high)) {
        for (const p of pkgs) actions.push({ op: 'set_priority', pkg: p, level: 'high' });
        continue;
      }
      if (findAction(s, ACTION_WORDS.set_priority_paused)) {
        for (const p of pkgs) actions.push({ op: 'set_priority', pkg: p, level: 'paused' });
        continue;
      }
      if (findAction(s, ACTION_WORDS.set_priority_low)) {
        for (const p of pkgs) actions.push({ op: 'set_priority', pkg: p, level: 'low' });
        continue;
      }
    }

    // 6. 锁定："专门盯""只做"。塔吊不是工种，走下面的 6b。
    if ((s.includes('专门盯') || s.includes('只做')) && pkg && trade && trade !== 'crane') {
      const n = findNum(s);
      if (n !== 'all') { actions.push({ op: 'lock', pkg, trade, n }); continue; }
    }
    // 6b. 塔吊指派：塔吊不是工种，队伍锁定那条规则会把它解析成不存在的 crane 工种。
    // "塔吊专门盯教学楼""两台塔吊给教学楼""教学楼配两台塔吊"都走 assign_crane。
    if (trade === 'crane' && pkg && (s.includes('专门盯') || s.includes('只做') || s.includes('给') || s.includes('派') || s.includes('配') || s.includes('盯'))) {
      const n = findNum(s);
      if (n !== 'all') { actions.push({ op: 'assign_crane', pkg, n }); continue; }
    }

    // 7. 镜头
    if (s.includes('带我去看') || s.includes('去看看')) {
      if (pkg) { actions.push({ op: 'camera', target: pkg }); continue; }
      if (s.includes('全景') || s.includes('overview')) { actions.push({ op: 'camera', target: 'overview' }); continue; }
      if (s.includes('校石')) { actions.push({ op: 'camera', target: 'stone' }); continue; }
    }
    if (s.includes('回到全景')) { actions.push({ op: 'camera', target: 'overview' }); continue; }

    // 8. 速度。"暂停"后面还跟着别的词（"暂停加班""暂停浇筑"）时不是暂停时间，交给前面的规则处理。
    if (s === '暂停' || (s.includes('暂停') && !findTrade(s) && !Object.keys(POLICY_WORDS).some((w) => s.includes(w)) && !CONCRETE_PATTERN.test(s))) { actions.push({ op: 'speed', value: 0 }); continue; }
    if (s.includes('继续')) { actions.push({ op: 'speed', value: 1 }); continue; }
    if (s.includes('快一点') || s.includes('加快') || s.includes('加速') || s.includes('快点')) { actions.push({ op: 'speed', value: 2 }); continue; }
    if (s.includes('慢一点') || s.includes('放慢') || s.includes('慢点')) { actions.push({ op: 'speed', value: 1 }); continue; }
    const speedMatch = s.match(/([123])倍速/);
    if (speedMatch) { actions.push({ op: 'speed', value: Number(speedMatch[1]) }); continue; }

    // 9. 局势分析：检查整个输入是否包含局势词（避免分句后人名单独成句）
    if (normalized.includes('卡') || normalized.includes('怎么办') || normalized.includes('建议') || normalized.includes('分析')) {
      // 如果当前句子是人名，跳过，等后面的句子处理
      if (!s.match(/^(李工|老陈|阿芳|黄师傅|小周|郑处长)$/)) {
        actions.push({ op: 'ask_advice' });
        continue;
      }
    }

    // 10. 聊天：句首出现人名或称呼（但如果整个输入包含局势词，跳过聊天）
    const npcMatch = s.match(/^(李工|老陈|阿芳|黄师傅|小周|郑处长)/);
    if (npcMatch) {
      const hasAdvice = normalized.includes('卡') || normalized.includes('怎么办') || normalized.includes('建议') || normalized.includes('分析');
      if (!hasAdvice) {
        const npcIds = { '李工': 'li', '老陈': 'chen', '阿芳': 'fang', '黄师傅': 'huang', '小周': 'zhou', '郑处长': 'zheng' };
        actions.push({ op: 'talk', npc: npcIds[npcMatch[1]], topic: s.slice(npcMatch[1].length) });
        continue;
      }
    }
  }

  // 去重：同一句话里已经有 answer_event，而所选选项的效果本来就包含某个 emergency 时，删掉重复的 emergency
  const hasAnswer = actions.some((a) => a.op === 'answer_event');
  if (hasAnswer && activeOptions) {
    const answer = actions.find((a) => a.op === 'answer_event');
    const chosenOpt = activeOptions.find((o) => o.key === answer.option);
    if (chosenOpt) {
      const coveredEmergencies = (chosenOpt.effects || []).filter((e) => e.startsWith('emergency')).map((e) => e.split(' ')[1]);
      for (let i = actions.length - 1; i >= 0; i--) {
        if (actions[i].op === 'emergency' && coveredEmergencies.includes(actions[i].key)) actions.splice(i, 1);
      }
    }
  }

  // 无法识别时的 clarify
  if (actions.length === 0) {
    if (normalized.includes('停了') && !findPkg(normalized) && !findTrade(normalized)) {
      clarify = '经理，停哪一栋？还是停加班？';
    }
  }

  // 去重：完全相同的 action 只保留一个
  const seen = new Set();
  const uniqueActions = [];
  for (const a of actions) {
    const key = JSON.stringify(a);
    if (!seen.has(key)) { seen.add(key); uniqueActions.push(a); }
  }

  return { actions: uniqueActions, speaker: 'li', reply: '', clarify };
}
