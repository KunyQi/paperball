// The small things that turn up on the desk of the demo. Which ones, and what is on them, is up to chance.
// Every kind gets a pair of dice and `t(english, chinese)`, and returns HTML. The same seed always gives the same thing, in either language.
// The jokes are not translations of each other: the English ones are Australian, the Chinese ones in the dry
// manner of Hong Kong films and television, but in standard Chinese, so that everybody gets them.

/** Random numbers that repeat for the same seed. */
export function dice(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let n = Math.imul(a ^ (a >>> 15), 1 | a);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32;
  };
  const between = (low, high) => low + Math.floor(next() * (high - low + 1));
  const of = list => list[Math.floor(next() * list.length)];
  const some = (list, count) => { const rest = [...list]; return Array.from({ length: Math.min(count, rest.length) }, () => rest.splice(Math.floor(next() * rest.length), 1)[0]); };
  return Object.assign(next, { between, of, some });
}

const two = n => String(n).padStart(2, '0');
const range = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const days = [['Mon', '一'], ['Tue', '二'], ['Wed', '三'], ['Thu', '四'], ['Fri', '五'], ['Sat', '六'], ['Sun', '日']];
const suits = {
  heart: 'M12 21C5 15.5 2 12 2 8.2 2 5 4.4 3 7 3c2.1 0 3.9 1.1 5 3 1.1-1.9 2.9-3 5-3 2.6 0 5 2 5 5.2C22 12 19 15.5 12 21z',
  diamond: 'M12 1.5 20 12l-8 10.5L4 12z',
  spade: 'M12 2c1 3 9 7 9 12.2 0 2.7-2 4.3-4.2 4.3-1.5 0-2.8-.7-3.6-1.9.2 2.2 1 3.8 2.6 5.4H8.2c1.6-1.6 2.4-3.2 2.6-5.4-.8 1.2-2.1 1.9-3.6 1.9C5 18.5 3 16.9 3 14.2 3 9 11 5 12 2z',
  club: 'M12 2a4.6 4.6 0 0 1 3.7 7.3A4.6 4.6 0 1 1 13.2 16.3c.2 2.4 1 4.1 2.6 5.7H8.2c1.6-1.6 2.4-3.3 2.6-5.7A4.6 4.6 0 1 1 8.3 9.3 4.6 4.6 0 0 1 12 2z',
};

/** What lies in the inbox: colour, initial, subject, first line. */
const letters = [
  ['#8c3f9e', ['R', '回'], ['RE: RE: RE: Not my job', '回复：回复：回复：不关我事'], ['Looping in Dazza, who is on leave', '已交给阿明跟进，阿明上个月离职了']],
  ['#b5531c', ['L', '续'], ['Your free trial is over, champ', '免费试用结束了'], ['We took a full year up front. Cheers', '已经帮你续了一年，不用谢']],
  ['#1f3fb5', ['T', '条'], ['We updated our terms', '条款更新了一点点'], ['94 pages. In short: yeah, nah', '一共 94 页，就当你看完了']],
  ['#2b7a4b', ['G', '健'], ['The gym misses ya', '健身房很想念你'], ['It has been 4 days. Fair enough', '你 4 天没来，肚腩先回来了']],
  ['#a3263f', ['W', '奖'], ['You little ripper, you won!!', '恭喜你中了大奖！！'], ['A chance to maybe win. Terms apply', '奖品：下次抽奖的入场券']],
  ['#0f6f86', ['P', '件'], ['Sorry we missed you', '派件失败：家里没人'], ['You were on the porch. We waved', '你在门口挥手，我们看到了']],
  ['#5a5f66', ['D', '勿'], ['do-not-reply', '本邮件无需回复'], ['Please reply so we know you saw it', '看完请回复一声']],
  ['#c0392b', ['U', '急'], ['URGENT', '【十万火急】'], ['No dramas, after smoko is fine', '不急，先喝完这杯茶']],
  ['#6b4fc4', ['S', '讲'], ['Webinar: how to save time', '讲座：如何节省时间'], ['3 hours, then a yarn', '全长三小时，问答另计']],
  ['#33707f', ['B', '家'], ['Strata: about the bins', '家族通知：今晚回家吃饭'], ['Someone knows what they did', '一家人，最重要是齐齐整整']],
  ['#96631a', ['H', '人'], ['HR: your sick day on Friday', '人事部：关于你昨天的病假'], ['Hope you are better. Nice tan', '好点了吗？沙滩那张照片拍得不错']],
];
export function mail(roll, t) {
  const minutes = roll.some(range(150, i => 425 + i), 3).sort((a, b) => b - a);
  return roll.some(letters, 3).map(([colour, initial, subject, line], i) => `<li><div class="row" data-name="mail${i + 1}"><span style="background:${colour}">${t(...initial)}</span><div><strong>${t(...subject)}</strong><small>${t(...line)}</small></div><time>${Math.floor(minutes[i] / 60)}:${two(minutes[i] % 60)}</time></div></li>`).join('');
}

/** `flat` things are pieces of interface: on an ordinary screen they lie straight, because small tilted type climbs in visible steps. */
export const kinds = {
  cookie: { flat: true, name: ['Cookie notice', '隐私弹窗'], make: (roll, t) => {
    const partners = roll.between(812, 1943).toLocaleString('en-US'), colour = roll.of(['#1f3fb5', '#1b1f1d', '#b3261e', '#6b3fc4']);
    return `<h2>${t('We reckon privacy matters', '你的隐私，我们很上心')}</h2><p>${t(`Us and ${partners} of our closest mates would like to follow you around. Nothing weird.`, `我们和 ${partners} 个合作伙伴想知道你去哪、吃什么、几点睡。关心你而已。`)}</p><b style="background:${colour}">${t('Yeah, righto', '好好好，都依你')}</b><i>${t(`Nah, let me read all ${partners}`, `逐个拒绝（${partners} 个，慢慢来）`)}</i>`;
  } },

  fine: { name: ['Parking fine', '违停罚单'], make: (roll, t) => {
    const place = roll.of([['Your own driveway', '自己家楼下'], ['Bus stop, no bus', '卸货区，正在卸货'], ['Behind the gum tree', '树后面，看到你了'], ['Out the front', '下车买碗云吞面']]), over = roll.between(1, 9), sum = roll.between(8, 29);
    return `<h2>${t('PARKING FINE', '违停罚单')}</h2><dl><dt>${t('Place', '地点')}</dt><dd>${t(...place)}</dd><dt>${t('Over by', '超时')}</dt><dd>${t(`${over} min. Sorry, mate`, `才 ${over} 分钟`)}</dd></dl><strong>$${t(sum * 5 + 60, sum * 10 + 50)}</strong><div class="bars"></div>`;
  } },

  meeting: { name: ['Meeting', '会议'], make: (roll, t) => {
    const [title, line] = roll.of([
      [['Meeting about the meeting', '开会讨论何时开会'], ['No agenda, no worries', '没有议程，没有结论']], [['Quick catch-up', '就说两句，很快'], ['Bring a plate', '请自备盒饭']],
      [['Stand-up, sitting down', '站立会议（坐着开）'], ['Shoes optional', '开镜头前请先穿裤子']], [['Could have been an email', '其实发封邮件就行'], ['Attendance is "optional"', '可以不来，老板会记住']],
      [['Brainstorm', '集思广益'], ['The boss already picked one', '老板已经想好了']], [['Project "She\'ll Be Right"', '家族会议：分家产'], ['She was not', '等律师到了再吵']]]);
    const hour = roll.between(7, 9), long = roll.of([60, 90, 120, 150]);
    return `<h2>${t(...title)}</h2><p>${t(`Monday ${hour}:00, ${long} min<br>${line[0]}`, `星期一 ${hour}:00，${long} 分钟<br>${line[1]}`)}</p>`;
  } },

  note: { name: ['Sticky note', '便利贴'], make: (roll, t) => {
    const [paper, ink] = roll.of([['#ff93ab', '#47111f'], ['#ffe26a', '#40350a'], ['#a9d9ff', '#0e2f4a'], ['#d9c6ff', '#2c1a55'], ['#ffb27a', '#4a2209']]);
    const text = roll.of([
      ['bin night!! which bin??', '打雷了！！下雨收衣服啊！！'], ['whose yoghurt? not YOURS, mate', '谁喝了我的奶茶？自首吧'], ['password: on the other note', '密码写在另一张上'], ['drink water. beer is not water', '多喝水。奶茶不算水'],
      ['call back whatsisname', '记得回电话（回给谁？）'], ['good idea!! forgot it', '好主意！！忘了是什么'], ['start running tomorrow. yeah, nah', '先吃饱，明天再减肥'], ['put the kettle on', '你饿不饿？我煮碗面给你吃']]);
    return `<span style="--paper:${paper};color:${ink}">${t(...text)}</span>`;
  } },

  weather: { flat: true, name: ['Weather', '天气'], make: (roll, t) => {
    const [sky, low, high, line] = roll.of([
      ['sun', 21, 26, ['Perfect day. Chuck a sickie.', '天气这么好，上班真浪费。']], ['rain', 9, 17, ['Four seasons before lunch.', '有雨，准时等你下班。']],
      ['sun', 38, 43, ['Bit warm. Seat belt is lava.', '地上可以煎蛋，七成熟。']], ['cloud', 12, 19, ['Saving it for the long weekend.', '平日不下，专等放假下。']], ['snow', -9, -2, ['Bit fresh. Shorts still on.', '不吃火锅，对不起这天气。']]]);
    const now = roll.between(low, high), first = roll.between(0, 6);
    const drops = sky === 'rain' ? '<path d="M17 39l-3 7M27 39l-3 7M37 39l-3 7" stroke="#bfe0ff" stroke-width="3" stroke-linecap="round"/>' : sky === 'snow' ? '<path d="M16 42h.1M26 46h.1M36 42h.1" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' : '';
    const sun = '<circle cx="26" cy="26" r="10" fill="#ffd84d"/><path d="M26 6v5M26 41v5M6 26h5M41 26h5M12 12l3.5 3.5M36.5 36.5 40 40M40 12l-3.5 3.5M15.5 36.5 12 40" stroke="#ffd84d" stroke-width="3" stroke-linecap="round"/>';
    return `<div class="sky ${sky}"><strong>${now}°</strong><svg viewBox="0 0 52 52" fill="none">${sky === 'sun' ? sun : `<path d="M14 35a9 9 0 0 1 1-17.9A12 12 0 0 1 38 19a8 8 0 0 1 0 16z" fill="#fff"/>${drops}`}</svg><p>${t(...line)}</p></div><ul>${range(4, i => `<li>${t(...days[(first + i) % 7])}<b>${now + roll.between(-4, 3)}°</b></li>`).join('')}</ul>`;
  } },

  alarm: { flat: true, name: ['Alarm', '闹钟'], make: (roll, t) => {
    const snoozed = roll.between(3, 14);
    return `<small>${t('Alarm', '闹钟')}</small><strong>${two(roll.between(5, 7))}:${two(roll.between(0, 11) * 5)}</strong><p>${t(`${snoozed} snoozes. Legend.`, `马上起（第 ${snoozed} 次）`)}</p><b>${t('Nah, five more', '再睡一下，就一下')}</b>`;
  } },

  calendar: { name: ['Calendar page', '日历'], make: (roll, t) => {
    const month = roll.between(0, 11), monday = roll() < .6;
    return `<b>${t(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month], ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'][month] + '月')}</b><strong>${roll.between(1, 28)}</strong><p>${monday ? t('Monday. Yeah, nah', '星期一，又是你') : t('Not Friday yet', '还没到星期五')}</p>`;
  } },

  battery: { flat: true, name: ['Battery', '电量'], make: (roll, t) => {
    const left = roll.between(1, 9), where = roll.of([['Charger: in the ute', '医生：我们已经尽力了'], ['Power bank: also flat', '充电宝：也没电了'], ['Power point: in the shed', '插座：在冰箱后面']]);
    return `<div class="cell"><i style="width:${left + 4}%"></i></div><strong>${left}%</strong><p>${t(...where)}</p>`;
  } },

  player: { flat: true, name: ['Music player', '音乐播放器'], make: (roll, t) => {
    const [title, artist] = roll.of([
      [['Swooping Season (Live)', '楼上装修（现场版）'], ['One Magpie', '冲击钻 feat. 隔壁大叔']], [['Hold Music in D Minor', '客服全忙（加长版）'], ['The Tax Office', '银行热线']],
      [['Leaf Blower, 7 a.m.', '大排档锅铲交响曲'], ['The Bloke Next Door', '全体伙计']], [['Cicadas (Extended Mix)', '凌晨麻将四重奏'], ['Every Tree in January', '隔壁四位太太']], [['One Blowfly', '一只蚊子'], ['Wrong Side of the Flyscreen', '左耳，凌晨三点']]]);
    const hue = roll.between(0, 359), long = roll.between(140, 420), at = roll.between(20, 80), now = Math.round(long * at / 100), clock = s => `${Math.floor(s / 60)}:${two(s % 60)}`;
    return `<div class="art" style="background:radial-gradient(circle at ${roll.between(20, 80)}% ${roll.between(20, 80)}%,hsl(${hue + 40} 95% 68%) 0 24%,transparent 25%),conic-gradient(from ${roll.between(0, 359)}deg at ${roll.between(30, 70)}% ${roll.between(30, 70)}%,hsl(${hue} 80% 52%),hsl(${hue + 90} 75% 42%),hsl(${hue + 200} 70% 34%),hsl(${hue} 80% 52%))"></div><div><strong>${t(...title)}</strong><small>${t(...artist)}</small><div class="line"><i style="width:${at}%"></i></div><p><span>${clock(now)}</span><span>-${clock(long - now)}</span></p></div>`;
  } },

  todo: { name: ['To-do list', '待办清单'], make: (roll, t) => {
    const list = roll.some([['put bins out', '交房租'], ['call mum back', '给妈妈打电话'], ['fix flyscreen', '还信用卡'], ['mow (maybe)', '减肥（明天）'], ['buy snags', '买菜'], ['learn to surf', '学会游泳'], ['name the spider', '收拾屋子（下个月）'], ['look busy', '假装很忙'], ['sunscreen!!', '喝凉茶'], ['water the cactus', '浇花（好像晚了）']], 4), done = roll.between(0, 3);
    return `<h2>${t('This arvo', '今天')}</h2><ul>${list.map((item, i) => `<li>${i === done ? `<s>${t(...item)}</s>` : t(...item)}</li>`).join('')}</ul>`;
  } },

  receipt: { cut: true, torn: true, name: ['Receipt', '小票'], make: (roll, t) => {
    const items = roll.some([['Flat white', '丝袜奶茶', 5], ['Oat milk', '少甜（照样甜）', 2], ['Meat pie', '菠萝油', 6], ['Tomato sauce', '去冰（照样收钱）', 1], ['Smashed avo', '干炒牛河', 9], ['Sunday surcharge', '与人拼桌', 3], ['Chat about footy', '伙计黑脸', 2], ['Paper bag', '外卖盒', 1]], 3).map(item => [...item, roll.between(1, 3)]);
    const sum = items.reduce((all, [, , price, count]) => all + price * count, 0), money = n => t(`${n}.00`, `${n * 5}.00`);
    return `<h2>${t('THE MILK BAR', '街角冰室')}</h2><dl>${items.map(([en, zh, price, count]) => `<dt>${count} ${t(en, zh)}</dt><dd>${money(price * count)}</dd>`).join('')}</dl><p><b>${t('TOTAL', '合计')}</b><b>$${money(sum)}</b></p><small>${t('Keep this for tax. Worth a crack.', '多谢光临，吃快点，有人等位')}</small><div class="bars"></div>`;
  } },

  pass: { cut: true, name: ['Boarding pass', '登机证'], make: (roll, t) => {
    const [from, to] = roll.some([['BED', '被窝'], ['ESK', '冰箱'], ['PUB', '茶楼'], ['BCH', '公司'], ['DNY', '厕所'], ['COU', '沙发']], 2), gate = roll.between(2, 9), late = roll.between(2, 9);
    return `<div><small>${t('BOARDING PASS', '登机证')}</small><h2>${t(...from)}<svg viewBox="0 0 24 24"><path d="M2 13.5 22 5l-5.5 15-4-6.5z" fill="#1f3fb5"/></svg>${t(...to)}</h2><p>${t(`${late} hours late. No worries`, `延误 ${late} 小时，先喝杯茶`)}</p></div><div><small>${t('GATE', '登机口')}</small><strong>${gate}<s>${gate + roll.between(20, 80)}</s></strong><small>${t('SEAT', '座位')} ${roll.between(21, 44)}E</small></div>`;
  } },

  chart: { flat: true, name: ['Chart', '图表'], make: (roll, t) => {
    const [title, line, falls] = roll.of([[['Motivation', '工作热情'], ['Monday to Friday', '星期一到星期五'], true], [['Savings', '账户余额'], ['since the smashed avo', '发工资之后'], true], [['Flies', '房租'], ['per snag', '近十年'], false], [['Spiders in the shed', '老板的消息'], ['since I last looked', '我放假期间'], false], [['Phone signal', '“改天喝茶”'], ['past the last servo', '真正喝到的概率'], true]]);
    const points = range(9, i => [i * 26, Math.round(8 + 62 * (falls ? i / 8 : 1 - i / 8) ** .8 + (roll() - .5) * 17)]), path = points.map(p => p.join(' ')).join('L'), colour = falls ? '#c42b1c' : '#1f3fb5', end = points.at(-1);
    return `<h2>${t(...title)}</h2><small>${t(...line)}</small><svg viewBox="-4 -6 222 94" fill="none"><path d="M0 8.5h208M0 34.5h208M0 60.5h208" stroke="#e3e7e4"/><path d="M${path}V84H0z" fill="${colour}" opacity=".13"/><path d="M${path}" stroke="${colour}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${end[0]}" cy="${end[1]}" r="5.5" fill="${colour}" stroke="#fff" stroke-width="2"/></svg>`;
  } },

  update: { flat: true, name: ['Update', '系统更新'], make: (roll, t) => {
    const done = roll.between(96, 99), day = roll.between(0, 6), left = roll.between(1, 4);
    return `<strong>${done}%</strong><h2>${t('Hang on a tick', '就快好了')}</h2><div class="line"><i style="width:${done}%"></i></div><p>${t(`${left} min, tops. We said that ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][day]}`, `还剩 ${left} 分钟，从星期${days[day][1]}说到现在`)}</p>`;
  } },

  password: { flat: true, name: ['New password', '设置密码'], make: (roll, t) => {
    const rules = roll.some([['Must be easier to forget', '太好记了，不行'], ['Needs one marsupial', '必须包含一款点心'], ['Same as your last 40', '和之前 40 个一样'], ['Kev is already using it', '阿强正在用这个'], ['Bit of a mouthful, mate', '没有 8，不够吉利'], ['Your dog\'s name. Again', '又是妈妈的生日？']], 2);
    return `<h2>${t('New password', '新密码')}</h2><b>${'•'.repeat(roll.between(8, 14))}</b><ul><li class="yes">${t('At least 8 characters', '至少 8 个字符')}</li>${rules.map(rule => `<li>${t(...rule)}</li>`).join('')}</ul>`;
  } },

  stars: { flat: true, name: ['Review', '评价'], make: (roll, t) => {
    const [what, quote] = roll.of([[['your flat white', '这杯奶茶'], ['Yeah, not bad.', '比老板的嘴还滑。']], [['the beach', '星期天的早茶'], ['Sandy.', '等位两小时，吃了二十分钟。']], [['this survey', '这份问卷'], ['Give it a rest, mate.', '你有完没完？']], [['Christmas lunch', '你儿子'], ['Still going.', '生块叉烧都比生他好。']], [['the queue', '这条队'], ['Long. Good yarn, but.', '先排再说，不知道排什么。']]]), given = roll.between(1, 4);
    return `<h2>${t(`How was ${what[0]}?`, `${what[1]}怎么样？`)}</h2><svg viewBox="0 0 170 32">${range(5, i => `<path transform="translate(${i * 34})" d="M16 2l4.3 9.1 9.9 1.3-7.3 6.9 1.9 9.9L16 24.3l-8.8 4.9 1.9-9.9-7.3-6.9 9.9-1.3z" fill="${i < given ? '#f5a800' : '#dde1de'}"/>`).join('')}</svg><p>${t(`"${quote[0]}"`, `“${quote[1]}”`)}</p>`;
  } },

  photo: { name: ['Photo', '照片'], make: (roll, t) => {
    const [scene, line] = roll.of([['sea', ['sunburnt by 9 a.m.', '无敌海景（踩凳看）']], ['hills', ['drop bear, just missed', '拍完照马上走']], ['night', ['last train. walked.', '末班车，刚刚开走']], ['hills', ['"easy walk", he said', '他说这条路很好走']], ['sea', ['no sharks (we think)', '晒到脱皮，值了']]]);
    const hue = roll.between(0, scene === 'sea' ? 22 : 50), x = roll.between(30, 130), hill = (y, high) => `M0 160V${y}C30 ${y - roll() * high} 50 ${y + roll() * high * .5} 80 ${y - roll() * high}S130 ${y - roll() * high} 160 ${y}V160z`;
    const inner = {
      sea: () => `<circle cx="${x}" cy="84" r="24" fill="#fff3c9"/><path d="M0 96h160v64H0z" fill="hsl(${190 + hue} 48% 38%)"/><path d="M${x - 24} 106h48M${x - 16} 116h32M${x - 9} 126h18M${x - 4} 136h8" stroke="#fff3c9" stroke-width="4" stroke-linecap="round" opacity=".75"/>`,
      hills: () => `<circle cx="${x}" cy="42" r="15" fill="#fffbe6"/><path d="${hill(96, 60)}" fill="hsl(${200 + hue} 30% 62%)"/><path d="${hill(114, 44)}" fill="hsl(${150 + hue} 32% 44%)"/><path d="${hill(138, 26)}" fill="hsl(${110 + hue} 38% 30%)"/>`,
      night: () => `<circle cx="${x}" cy="36" r="13" fill="#fdf6d8"/><path d="M0 160V96h26V74h28v34h18V58h30v40h22V80h36v80z" fill="#0c1220"/><path d="${range(16, () => `M${8 + roll.between(0, 9) * 15} ${112 + roll.between(0, 3) * 12}h5v6h-5z`).join('')}" fill="#ffd66b"/>`,
    }[scene]();
    const air = { sea: `linear-gradient(hsl(${15 + hue} 90% 62%),hsl(${35 + hue} 95% 78%) 60%)`, hills: `linear-gradient(hsl(${195 + hue} 75% 72%),hsl(${40 + hue} 80% 88%) 70%)`, night: `linear-gradient(hsl(${225 + hue} 50% 18%),hsl(${270 + hue} 45% 42%))` }[scene];
    return `<svg viewBox="0 0 160 160" style="background:${air}">${inner}</svg><p>${t(...line)}</p>`;
  } },

  coupon: { cut: true, name: ['Coupon', '优惠券'], make: (roll, t) => {
    const off = roll.between(1, 4), over = roll.between(3, 9) * 100;
    return `<div style="--paper:${roll.of(['#ff6b35', '#e23d5b', '#7049d8', '#1f6fd6'])}"><div><strong>${t(`$${off} OFF`, `减 ${off} 块`)}</strong><span>${t(`when you spend $${over}`, `买满 $${over} 才能用`)}</span></div><small>${t(...roll.of([['Expired yesterday. Bugger', '昨天刚刚过期'], ['Not valid in Tassie. Sorry, Tassie', '星期一至星期日不适用'], ['Everywhere but here', '最终解释权归老板娘']]))}</small></div>`;
  } },

  fortune: { name: ['Fortune', '签语'], make: (roll, t) => `<p style="color:${roll.of(['#b3261e', '#1f3fb5'])}">${t(...roll.of([['You will bin a piece of paper today.', '你今天会扔掉一张纸。'], ['Someone is watching over you. It is a magpie.', '有人一直惦记着你：银行。'], ['A long drive awaits. Do not trust the servo pie.', '前方的路还很长：排队等位。'], ['She\'ll be right. She has been wrong before.', '出来刷卡，迟早要还的。'], ['Trust the undo button. Good bloke.', '世上只有撤销键靠得住。']]))}</p><small>${roll.some(range(49, i => i + 1), 6).sort((a, b) => a - b).join('  ')}</small>` },

  sock: { cut: true, torn: true, name: ['Lost sock poster', '寻袜启事'], make: (roll, t) => {
    const hue = roll.between(0, 359), body = 'M34 6h34v44c0 8 5 12 13 17l18 11c10 6 11 18 3 25-7 6-16 5-25 0L47 85C37 79 34 72 34 60z';
    const stripes = range(roll.between(2, 4), i => `M34 ${20 + i * 11}h34`).join(''), gone = roll.some(range(6, i => i), roll.between(1, 3));
    return `<div><h2>${t('LOST', '寻袜启事')}</h2><svg viewBox="0 0 136 116" fill="none"><path d="${body}" fill="hsl(${hue} 70% 55%)"/><path d="${stripes}" stroke="hsl(${hue + 150} 70% 88%)" stroke-width="5"/><path d="M84 107c-3-9 2-18 12-22l3 2c10 6 11 18 3 25-5 4-11 5-18 2z" fill="hsl(${hue} 70% 38%)"/></svg><p>${t('Answers to Gary. Last seen near the dryer.', '阿左，回来吧，妈妈不骂你了。')}</p></div><ul>${range(6, i => `<li${gone.includes(i) ? ' class="gone"' : ''}>${t('GARY', '阿左')}</li>`).join('')}</ul>`;
  } },

  lottery: { name: ['Lottery ticket', '彩票'], make: (roll, t) => {
    const from = roll.between(2, 3), drawn = roll.some(range(15, i => i * 3 + 3 + from), 5).sort((a, b) => a - b); // far enough apart for one beside each
    const row = list => `<div>${list.map(n => `<b>${n}</b>`).join('')}</div>`;
    return `<h2>${t('SO CLOSE, MATE', '就差一点点！')}</h2><small>${t('Drawn', '开奖结果')}</small>${row(drawn)}<small>${t('Yours', '你买的那注')}</small>${row(drawn.map(n => n + (roll() < .5 ? 1 : -1)))}`;
  } },

  dialog: { flat: true, name: ['Dialog box', '对话框'], make: (roll, t) => {
    const [title, line, yes, no] = roll.of([[['Save', '取消'], ['Want to keep your changes?', '你真的要取消“取消”吗？'], ['Yeah, nah', '取消'], ['Nah, yeah', '取消']], [['Error', '错误'], ['It worked. No idea how.', '操作成功，我也没想到。'], ['Too easy', '哇'], ['Again', '再来']], [['Please confirm', '请确认'], ['You sure you\'re sure?', '你这样做，对得起爷爷吗？'], ['Yeah', '对得起'], ['Reckon so', '管不了了']], [['Keyboard', '键盘'], ['No keyboard found. Give any key a whack.', '找不到键盘，请按任意键。'], ['Any', '任意'], ['Whack', '键']], [['Disk full', '系统错误'], ['She\'s chockers. Bin something.', '发生这种事，大家都不想的。'], ['Fair enough', '算了'], ['Not my ute', '煮碗面']]]);
    return `<h2>${t(...title)}<i>×</i></h2><div><span>!</span><p>${t(...line)}</p></div><footer><b>${t(...yes)}</b><b>${t(...no)}</b></footer>`;
  } },

  settings: { flat: true, name: ['Settings', '设置'], make: (roll, t) => {
    const rows = roll.of([[['Notifications', '通知'], ['Fewer notifications', '少一点通知'], ['Notify me about this', '通知少了请通知我']], [['Dark mode', '深色模式'], ['Darker mode', '再深一点'], ['Paid the power bill', '交了电费']], [['Work', '上班'], ['Smoko', '下班'], ['Balance', '平衡（缺货）']], [['Slip', '空调 17 度'], ['Slop', '空调 16 度'], ['Slap', '再穿件外套']]]);
    return `<ul>${rows.map(row => `<li>${t(...row)}<i class="${roll() < .55 ? 'on' : ''}" style="--on:${roll.of(['#1f8a5b', '#1f3fb5', '#d1662a'])}"></i></li>`).join('')}</ul>`;
  } },

  oxo: { name: ['Noughts and crosses', '井字棋'], make: (roll, t) => {
    const wobble = n => n + (roll() - .5) * 5, moves = roll.some(range(9, i => i), 7);
    const marks = moves.map((cell, i) => { const x = 30 + cell % 3 * 44, y = 30 + Math.floor(cell / 3) * 44, r = wobble(12); return i % 2 ? `M${x - r} ${wobble(y)}a${r} ${wobble(12)} 0 1 1 .5 3` : `M${wobble(x - 12)} ${wobble(y - 12)}L${wobble(x + 12)} ${wobble(y + 12)}M${wobble(x + 12)} ${wobble(y - 12)}L${wobble(x - 12)} ${wobble(y + 12)}`; });
    const pen = list => list.filter(Boolean).join('');
    return `<svg viewBox="0 0 148 148" fill="none" stroke-width="3.5" stroke-linecap="round"><path d="M${wobble(52)} 9L${wobble(52)} 140M${wobble(96)} 8L${wobble(96)} 139M9 ${wobble(52)}L140 ${wobble(52)}M8 ${wobble(96)}L139 ${wobble(96)}" stroke="#3d4652"/><path d="${pen(marks.map((m, i) => i % 2 ? '' : m))}" stroke="#c42b1c"/><path d="${pen(marks.map((m, i) => i % 2 ? m : ''))}" stroke="#1f3fb5"/></svg>`;
  } },

  card: { name: ['Playing card', '扑克牌'], make: roll => {
    const suit = roll.of(Object.keys(suits)), rank = roll.of(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']), colour = suit === 'heart' || suit === 'diamond' ? '#c8201f' : '#17191c', pip = `<svg viewBox="0 0 24 24"><path d="${suits[suit]}" fill="${colour}"/></svg>`;
    return `<b style="color:${colour}">${rank}${pip}</b>${pip}<b style="color:${colour}">${rank}${pip}</b>`;
  } },

  swatch: { name: ['Colour card', '色卡'], make: (roll, t) => {
    const [name, h, s, l] = roll.of([[['Monday Grey', '星期一灰'], 210, 9, 52], [['Tradie Singlet', '加班蓝'], 224, 64, 36], [['Flat White', '丝袜奶茶'], 30, 42, 70], [['Galah Pink', '包租婆桃红'], 322, 72, 55], [['Op Shop Carpet', '酒楼地毯'], 262, 16, 42], [['Snag, Forgotten', '隔夜凉茶'], 24, 52, 24], [['Sunburn, Day 1', '咸蛋黄'], 18, 92, 56], [['Wattle', '菠萝包皮'], 48, 96, 66]]);
    const [a, b, c] = [h + roll.between(-8, 8), s + roll.between(-6, 4), l + roll.between(-6, 6)];
    return `<div style="background:hsl(${a} ${b}% ${c}%)"></div><strong>${t(...name)}</strong><small>${roll.between(11, 19)}-${two(roll.between(4, 64))}${roll.between(10, 99)}</small>`;
  } },

  chat: { flat: true, name: ['Message', '消息'], make: (roll, t) => {
    const [who, line, late] = roll.of([[['Boss', '老板'], ['You about, mate?', '在吗？'], true], [['Landlord', '包租婆'], ['Leak? Nah, water feature.', '下个月加租，不用谢。'], false], [['Mum', '妈妈'], ['Call me. Nobody died.', '回不回来吃饭？有汤。'], false], [['Barbie on Saturday (248)', '相亲相爱一家人（248）'], ['So who has the tongs?', '是谁把三叔踢出群的？'], false], [['Tradie', '阿强'], ['On my way. Thursday-ish.', '到了到了（刚起床）'], false]]);
    return `<h2>${t(...who)}<time>${late ? '23' : two(roll.between(6, 21))}:${two(roll.between(0, 59))}</time></h2><p>${t(...line)}</p><span><i></i><i></i><i></i></span>`;
  } },

  code2d: { name: ['QR code', '二维码'], make: (roll, t) => {
    const n = 21, eye = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([a, b]) => x >= a - 1 && x <= a + 7 && y >= b - 1 && y <= b + 7);
    const dots = range(n * n, i => (!eye(i % n, Math.floor(i / n)) && roll() < .48 ? `M${i % n} ${Math.floor(i / n)}h1v1h-1z` : '')).join('');
    const eyes = [[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`).join('');
    return `<svg viewBox="0 0 21 21" shape-rendering="crispEdges"><path d="${dots}${eyes}" fill="#1b1f1d"/></svg><p>${t(...roll.of([['Scan for a bigger QR code', '扫完还有个更大的码'], ['Go on, give it a burl', '扫来扫去，还是这张纸'], ['Menu, wifi, regrets', '菜单、WiFi、后悔药']]))}</p>`;
  } },

  steps: { flat: true, name: ['Step counter', '步数'], make: (roll, t) => {
    const steps = roll.between(38, 940), hue = roll.of([[340, 100, 62], [85, 90, 55], [190, 95, 55]]), round = 2 * Math.PI * 40;
    return `<svg viewBox="0 0 100 100" fill="none" stroke-width="11" stroke-linecap="round"><circle cx="50" cy="50" r="40" stroke="hsl(${hue[0]} 45% 22%)"/><circle cx="50" cy="50" r="40" stroke="hsl(${hue[0]} ${hue[1]}% ${hue[2]}%)" stroke-dasharray="${(round * steps / 3000).toFixed(1)} 400" transform="rotate(-90 50 50)"/></svg><div><strong>${steps}</strong><small>${t('of 10,000 steps', '目标 10,000 步')}</small><p>${t(...roll.of([['Mostly to the esky', '大半是去开冰箱'], ['The dog did the rest', '是手机自己在抖'], ['Yeah, not bad', '还说要去爬山']]))}</p></div>`;
  } },

  stamp: { cut: true, name: ['Postage stamp', '邮票'], make: (roll, t) => {
    const hue = roll.between(0, 359), x = roll.between(30, 70), art = roll.of([
      () => `<circle cx="${x}" cy="34" r="17" fill="hsl(${hue + 40} 95% 72%)"/><path d="M0 74L28 40l20 22 16-16 36 34v30H0z" fill="hsl(${hue} 45% 28%)"/>`,
      () => `<path d="M50 18c18 0 26 14 26 30S66 84 50 84 24 64 24 48s8-30 26-30z" fill="hsl(${hue + 180} 70% 70%)"/><path d="M50 18v66M24 48h52M32 28c10 10 26 10 36 0M32 72c10-10 26-10 36 0" stroke="hsl(${hue} 45% 28%)" stroke-width="3" fill="none"/>`,
      () => `<path d="M50 16l9 22 24 2-18 16 6 24-21-13-21 13 6-24-18-16 24-2z" fill="hsl(${hue + 60} 90% 74%)"/>`,
    ])();
    return `<div><svg viewBox="0 0 100 110" style="background:hsl(${hue} 58% 46%)">${art}<text x="8" y="102" fill="#fff" font-size="17" font-weight="700">${roll.between(1, 9)}${t('c', '角')}</text></svg></div>`;
  } },

  code: { flat: true, name: ['Code', '代码'], make: () => `<pre>import { <b>wastebasket</b> } from <u>'paperball'</u>\n\nconst bin = <b>wastebasket</b>()\nbin.<b>toss</b>(card)</pre>` },
};
