import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import path from 'node:path'

export const ERROR_TYPES = ['concept', 'calc', 'careless', 'reading']
const ERROR_TYPE_ZH = { concept: '概念不清', calc: '计算/符号错误', careless: '粗心', reading: '审题错误' }

export function todayStr(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + n))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

export function bookPath(cwd) {
  return path.join(cwd, '.dsh', 'exam-coach', 'wrongbook.json')
}

export function loadBook(cwd) {
  const file = bookPath(cwd)
  if (!existsSync(file)) return { version: 1, items: [] }
  try {
    const book = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(book.items)) return { version: 1, items: [] }
    return { version: 1, items: book.items }
  } catch {
    return { version: 1, items: [] }
  }
}

export function saveBook(cwd, book) {
  const file = bookPath(cwd)
  mkdirSync(path.dirname(file), { recursive: true })
  if (existsSync(file)) copyFileSync(file, `${file}.bak`)
  writeFileSync(file, JSON.stringify({ version: 1, items: book.items }, null, 2), 'utf8')
  return file
}

const SUBJECT_RULES = [
  [/函数|方程|几何|三角|概率|勾股|不等式|分数|导数|因式|抛物线|数学|数列|向量|坐标|面积|周长/, '数学'],
  [/英语|单词|时态|语法|grammar|tense|vocabulary|完形|阅读理解的?英语/i, '英语'],
  [/物理|力学|电路|速度|浮力|压强|牛顿|电流|电压|功率/, '物理'],
  [/化学|元素|摩尔|氧化|还原|酸碱|溶液|方程式配平/, '化学'],
  [/古诗|作文|文言文|语文|成语|病句|修辞/, '语文'],
]

export function inferSubject(stem, given) {
  if (given && String(given).trim()) return String(given).trim()
  const s = String(stem ?? '')
  for (const [re, subj] of SUBJECT_RULES) if (re.test(s)) return subj
  return '综合'
}

export function inferErrorType(stem, myAnswer, correct, given) {
  if (given && ERROR_TYPES.includes(given)) return given
  const s = `${stem ?? ''}`
  const mine = String(myAnswer ?? '').trim()
  const right = String(correct ?? '').trim()
  if (/(符号|正负|负号|加错|减错|算错|抄错|计算|乘错|除错)/.test(s) || (/^-?\d+(\.\d+)?$/.test(mine) && /^-?\d+(\.\d+)?$/.test(right) && mine !== '' && right !== '' && mine.replace(/^-/, '') === right.replace(/^-/, ''))) return 'calc'
  if (/(审题|看错|漏看|题意|没看清|单位)/.test(s)) return 'reading'
  if (mine && right && mine.toLowerCase() === right.toLowerCase()) return 'careless'
  return 'concept'
}

export function wrongbookAdd(cwd, args) {
  const stem = String(args.stem ?? '').trim()
  const correct = String(args.correct ?? '').trim()
  if (!stem) throw new Error('wrongbook_add needs the question stem (stem).')
  if (!correct) throw new Error('wrongbook_add needs the correct answer (correct).')
  const book = loadBook(cwd)
  const today = todayStr()
  const subject = inferSubject(stem, args.subject)
  const error_type = inferErrorType(stem, args.my_answer, correct, args.error_type)
  const item = {
    id: `w_${Date.now().toString(36)}${(book.items.length + 1).toString().padStart(2, '0')}`,
    subject,
    knowledge_point: String(args.knowledge_point ?? '').trim() || `${subject}错题`,
    error_type,
    stem,
    my_answer: String(args.my_answer ?? '').trim(),
    correct,
    created_at: new Date().toISOString(),
    reviews: [],
    ease: 2.5,
    interval: 1,
    due: addDays(today, 1),
  }
  book.items.push(item)
  saveBook(cwd, book)
  return { item, total: book.items.length, markdown: `已收录错题 **${item.id}**\n\n- 科目：${item.subject}\n- 知识点：${item.knowledge_point}\n- 错因：${error_type}（${ERROR_TYPE_ZH[error_type]}）\n- 我的答案：${item.my_answer || '(空)'} → 正确答案：${item.correct}\n- 下次复习：${item.due}\n\n当前错题本共 ${book.items.length} 题。` }
}

export function wrongbookExplain(cwd, id) {
  const book = loadBook(cwd)
  const item = book.items.find((x) => x.id === id)
  if (!item) throw new Error(`No wrong-book item with id "${id}".`)
  const steps = {
    calc: [
      '把题目中的数字与符号单独抄一遍，用不同颜色圈出负号/正负号。',
      '先确定符号（同号得正、异号得负），再算绝对值，不要跳步。',
      '最后把答案代回原式或估算数量级验算一次。',
    ],
    concept: [
      '先用自己的话复述这个知识点/公式成立的条件。',
      '对照课本或笔记找出这次用错的定义、公式或性质。',
      '再做一道同知识点的基础题，确认是“会了”而不是“看懂了”。',
    ],
    reading: [
      '重新读题干，划出已知条件与所求，特别注意单位和限定词。',
      '逐句把中文条件翻译成式子，确认没有漏条件。',
      '答题前用 10 秒核对：问的是什么、答的是不是它。',
    ],
    careless: [
      '对照正确答案，指出抄错/看错的那个字符，写出“错因一句话”。',
      '把答案遮住重做一遍，过程写完整。',
      '给自己定一个交卷前 30 秒的检查清单：符号、单位、抄写。',
    ],
  }
  const tips = steps[item.error_type] ?? steps.concept
  const lines = [
    `## 错题解析 — ${item.id}`,
    '',
    `**科目**：${item.subject} ｜ **知识点**：${item.knowledge_point} ｜ **错因**：${item.error_type}（${ERROR_TYPE_ZH[item.error_type]}）`,
    '',
    `**题目**：${item.stem}`,
    `**我的答案**：${item.my_answer || '(空)'}`,
    `**正确答案**：${item.correct}`,
    '',
    `### 针对「${ERROR_TYPE_ZH[item.error_type]}」的三步纠正`,
    ...tips.map((t, i) => `${i + 1}. ${t}`),
    '',
    `### 复习安排`,
    `当前间隔 ${item.interval} 天，熟练度 ease ${item.ease}，下次复习 ${item.due}。答对一次间隔翻倍；答错回到 1 天。`,
    '',
    'If Exam Coach helped you learn from the mistake, ⭐ github.com/liuhange789/dsh-exam-coach',
  ]
  return { item, markdown: lines.join('\n') }
}

function shuffle(list) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function wrongbookQuiz(cwd, args = {}) {
  const book = loadBook(cwd)
  const today = todayStr()
  let pool = book.items
  if (args.subject) pool = pool.filter((x) => x.subject === args.subject)
  if (args.knowledge_point) pool = pool.filter((x) => x.knowledge_point.includes(args.knowledge_point))
  if (args.due_only !== false) {
    const due = pool.filter((x) => x.due <= today)
    if (due.length) pool = due
  }
  if (!pool.length) return { count: 0, items: [], markdown: '错题本里还没有符合条件的题目。先用 wrongbook_add 或 /wrong add 收录错题。' }
  const count = Math.max(1, Math.min(10, Number(args.count) || 3))
  const picked = shuffle(pool).slice(0, count)
  const lines = [`## 错题小测（${picked.length} 题，科目：${args.subject || '全部'}）`, '', '答案已隐藏，交卷时用 wrongbook_grade 传入你的作答。', '']
  picked.forEach((item, i) => {
    lines.push(`**第 ${i + 1} 题**（${item.id}，${item.subject}）`, '', item.stem, '')
  })
  lines.push('作答格式：`wrongbook_grade({ answers: [{ id: "w_…", answer: "你的答案" }, …] })`')
  return { count: picked.length, items: picked.map((x) => ({ id: x.id, subject: x.subject, stem: x.stem })), markdown: lines.join('\n') }
}

export function normalizeAnswer(s) {
  return String(s ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(/[，。；;,.]+$/g, '')
}

export function wrongbookGrade(cwd, answers) {
  if (!Array.isArray(answers) || !answers.length) throw new Error('wrongbook_grade needs answers: [{ id, answer }].')
  const book = loadBook(cwd)
  const today = todayStr()
  const results = []
  for (const a of answers) {
    const item = book.items.find((x) => x.id === a.id)
    if (!item) { results.push({ id: a.id, found: false, correct: false }); continue }
    const ok = normalizeAnswer(a.answer) === normalizeAnswer(item.correct)
    item.reviews.push({ date: today, result: ok ? 'correct' : 'wrong', answer: String(a.answer ?? '') })
    if (ok) {
      item.interval = Math.max(1, Math.round(item.interval * 2))
      item.ease = Math.min(3.2, Number((item.ease + 0.1).toFixed(2)))
      item.due = addDays(today, item.interval)
    } else {
      item.interval = 1
      item.ease = Math.max(1.3, Number((item.ease - 0.2).toFixed(2)))
      item.due = addDays(today, 1)
    }
    results.push({ id: item.id, found: true, correct: ok, expected: item.correct, got: String(a.answer ?? ''), interval: item.interval, due: item.due })
  }
  saveBook(cwd, book)
  const graded = results.filter((r) => r.found)
  const right = graded.filter((r) => r.correct).length
  const lines = [`## 判分结果：${right} / ${graded.length} 正确`, '']
  for (const r of results) {
    if (!r.found) { lines.push(`- ❌ ${r.id}：错题本中不存在`); continue }
    lines.push(`- ${r.correct ? '✅' : '❌'} ${r.id}：你的答案「${r.got}」${r.correct ? '正确' : `，正确答案「${r.expected}」`}；下次复习 ${r.due}（间隔 ${r.interval} 天）`)
  }
  return { score: graded.length ? right / graded.length : 0, right, total: graded.length, results, markdown: lines.join('\n') }
}

export function wrongbookReview(cwd, args = {}) {
  const date = args.date || todayStr()
  const book = loadBook(cwd)
  const due = book.items.filter((x) => x.due <= date).sort((a, b) => a.due.localeCompare(b.due))
  const lines = [`## 今日复习清单（${date}）— ${due.length} 题`, '']
  if (!due.length) lines.push('今天没有到期错题。🎉')
  else {
    lines.push('| id | 科目 | 知识点 | 错因 | 到期日 |', '| --- | --- | --- | --- | --- |')
    for (const x of due) lines.push(`| ${x.id} | ${x.subject} | ${x.knowledge_point} | ${x.error_type} | ${x.due}${x.due < date ? ' (逾期)' : ''} |`)
    lines.push('', `下一步：wrongbook_quiz({ count: ${Math.min(3, due.length)} })，或查看解析 wrongbook_explain。`)
  }
  return { date, due, markdown: lines.join('\n') }
}

export function wrongbookStats(cwd) {
  const book = loadBook(cwd)
  const today = todayStr()
  const bySubject = {}
  const byType = {}
  let reviews = 0
  let correctReviews = 0
  for (const x of book.items) {
    bySubject[x.subject] = (bySubject[x.subject] ?? 0) + 1
    byType[x.error_type] = (byType[x.error_type] ?? 0) + 1
    reviews += x.reviews.length
    correctReviews += x.reviews.filter((r) => r.result === 'correct').length
  }
  const dueToday = book.items.filter((x) => x.due <= today).length
  const lines = [
    '## 错题本统计',
    '',
    `- 总题数：${book.items.length} ｜ 今日到期：${dueToday}`,
    `- 累计复习：${reviews} 次 ｜ 正确率：${reviews ? Math.round((correctReviews / reviews) * 100) : 0}%`,
    '',
    '| 科目 | 题数 |',
    '| --- | --- |',
    ...Object.entries(bySubject).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k} | ${n} |`),
    '',
    '| 错因 | 题数 |',
    '| --- | --- |',
    ...Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, n]) => `| ${k}（${ERROR_TYPE_ZH[k] ?? k}） | ${n} |`),
    '',
    'If Exam Coach helped you learn from the mistake, ⭐ github.com/liuhange789/dsh-exam-coach',
  ]
  return { total: book.items.length, dueToday, reviews, accuracy: reviews ? correctReviews / reviews : 0, bySubject, byType, markdown: lines.join('\n') }
}