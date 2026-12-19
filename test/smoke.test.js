import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, name, inject } from '../src/index.js'
import { addDays, bookPath, loadBook, saveBook, todayStr, wrongbookAdd, wrongbookExplain, wrongbookGrade, wrongbookQuiz, wrongbookReview, wrongbookStats } from '../src/core/wrongbook.js'

function mockCtx() {
  const tools = new Map()
  const commands = new Map()
  return {
    tools, commands,
    ctx: {
      log() {},
      tools: { register: (d) => { tools.set(d.name, d); return () => tools.delete(d.name) } },
      commands: { register: (d) => { commands.set(d.name, d); return () => commands.delete(d.name) } },
    },
  }
}

async function tmp() {
  return mkdtemp(path.join(os.tmpdir(), 'dsh-exam-coach-'))
}

test('plugin contract: 6 tools + 1 command', () => {
  const { ctx, tools, commands } = mockCtx()
  const dispose = apply(ctx)
  assert.equal(name, 'dsh-exam-coach')
  assert.deepEqual([...inject].sort(), ['commands', 'tools'])
  assert.deepEqual([...tools.keys()].sort(), ['wrongbook_add', 'wrongbook_explain', 'wrongbook_grade', 'wrongbook_quiz', 'wrongbook_review', 'wrongbook_stats'])
  assert.deepEqual([...commands.keys()], ['wrong'])
  dispose()
  assert.equal(tools.size, 0)
})

test('wrongbook_add: 一次函数/二次方程 sign error → subject=数学, error_type=calc; file schema & .bak', async () => {
  const dir = await tmp()
  try {
    const r1 = wrongbookAdd(dir, { stem: '已知一次函数 y = -2x + 3，当 x = -1 时求 y 的值（我把符号算错了）', my_answer: '-1', correct: '5', knowledge_point: '一次函数' })
    assert.equal(r1.item.subject, '数学')
    assert.equal(r1.item.error_type, 'calc')
    assert.equal(r1.item.interval, 1)
    assert.equal(r1.item.ease, 2.5)
    assert.equal(r1.item.due, addDays(todayStr(), 1))
    assert.equal(r1.item.created_at.length > 10, true)

    const r2 = wrongbookAdd(dir, { stem: '解二次方程 x² - 5x + 6 = 0，我漏了负号', my_answer: '2', correct: '2 或 3' })
    assert.equal(r2.item.subject, '数学')
    assert.equal(r2.item.error_type, 'calc')

    assert.ok(existsSync(bookPath(dir)))
    assert.ok(existsSync(`${bookPath(dir)}.bak`), '.bak must be written before overwriting')
    const raw = JSON.parse(await readFile(bookPath(dir), 'utf8'))
    assert.equal(raw.version, 1)
    assert.equal(raw.items.length, 2)
    for (const key of ['id', 'subject', 'knowledge_point', 'error_type', 'stem', 'my_answer', 'correct', 'created_at', 'reviews', 'ease', 'interval', 'due']) {
      assert.ok(key in raw.items[0], `missing field ${key}`)
    }
    assert.match(raw.items[0].id, /^w_/)

    const concept = wrongbookAdd(dir, { stem: '什么是光合作用的场所？', my_answer: '线粒体', correct: '叶绿体', subject: '生物', error_type: 'concept' })
    assert.equal(concept.item.error_type, 'concept')
    assert.equal(concept.item.subject, '生物')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('wrongbook_quiz: count=3 and answers are hidden', async () => {
  const dir = await tmp()
  try {
    for (let i = 1; i <= 4; i += 1) {
      wrongbookAdd(dir, { stem: `第 ${i} 题：求一次函数 y = ${i}x 在 x = 1 时的值`, my_answer: '0', correct: `SECRET-ANSWER-${i}`, knowledge_point: '一次函数' })
    }
    const quiz = wrongbookQuiz(dir, { count: 3 })
    assert.equal(quiz.count, 3)
    assert.equal(quiz.items.length, 3)
    assert.ok(!quiz.markdown.includes('SECRET-ANSWER'), 'quiz must not reveal answers')
    assert.match(quiz.markdown, /答案已隐藏/)
    for (const it of quiz.items) assert.ok(!('correct' in it))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('wrongbook_grade: 2 correct + 1 wrong is graded correctly and updates intervals', async () => {
  const dir = await tmp()
  try {
    const a = wrongbookAdd(dir, { stem: '一次函数题 A', my_answer: 'x', correct: 'AAA', knowledge_point: '一次函数' }).item
    const b = wrongbookAdd(dir, { stem: '一次函数题 B', my_answer: 'x', correct: 'BBB', knowledge_point: '一次函数' }).item
    const c = wrongbookAdd(dir, { stem: '一次函数题 C', my_answer: 'x', correct: 'CCC', knowledge_point: '一次函数' }).item
    const res = wrongbookGrade(dir, [{ id: a.id, answer: 'aaa' }, { id: b.id, answer: 'BBB' }, { id: c.id, answer: 'WRONG' }])
    assert.equal(res.right, 2)
    assert.equal(res.total, 3)
    assert.ok(Math.abs(res.score - 2 / 3) < 1e-9)
    const book = loadBook(dir)
    const today = todayStr()
    const after = Object.fromEntries(book.items.map((x) => [x.id, x]))
    assert.equal(after[a.id].interval, 2)
    assert.equal(after[a.id].due, addDays(today, 2))
    assert.equal(after[b.id].interval, 2)
    assert.equal(after[c.id].interval, 1)
    assert.equal(after[c.id].due, addDays(today, 1))
    assert.equal(after[a.id].reviews.length, 1)
    assert.equal(after[c.id].reviews[0].result, 'wrong')
    // second correct on A doubles again: 2 → 4
    wrongbookGrade(dir, [{ id: a.id, answer: 'AAA' }])
    assert.equal(loadBook(dir).items.find((x) => x.id === a.id).interval, 4)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('wrongbook_review: an item due yesterday appears in today\'s list', async () => {
  const dir = await tmp()
  try {
    const item = wrongbookAdd(dir, { stem: '二次方程：x² = 4 的解', my_answer: '2', correct: '±2', knowledge_point: '二次方程' }).item
    const book = loadBook(dir)
    book.items[0].due = addDays(todayStr(), -1)
    saveBook(dir, book)
    const review = wrongbookReview(dir, {})
    assert.equal(review.due.length, 1)
    assert.equal(review.due[0].id, item.id)
    assert.match(review.markdown, /逾期/)
    const future = wrongbookReview(dir, { date: addDays(todayStr(), 5) })
    assert.equal(future.due.length, 1)
    const longAgo = wrongbookReview(dir, { date: addDays(todayStr(), -5) })
    assert.equal(longAgo.due.length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('explain + stats + /wrong command', async () => {
  const dir = await tmp()
  try {
    const { ctx, tools, commands } = mockCtx()
    apply(ctx)
    const exec = { agent: { cwd: dir } }
    const added = await tools.get('wrongbook_add').execute({ stem: '已知一次函数 y = 2x，符号算错', my_answer: '-2', correct: '2' }, exec)
    assert.match(added, /科目：数学/)
    assert.match(added, /错因：calc/)
    const id = loadBook(dir).items[0].id
    const exp = await tools.get('wrongbook_explain').execute({ id }, exec)
    assert.match(exp, /三步纠正/)
    assert.match(exp, /符号/)
    const stats = await tools.get('wrongbook_stats').execute({}, exec)
    assert.match(stats, /总题数：1/)
    const cmd = await commands.get('wrong').handler({ rawInput: 'add 二次方程 x²=4 || 2 || ±2 #二次方程', agent: { cwd: dir } })
    assert.equal(cmd.kind, 'success')
    assert.match(cmd.text, /已收录错题/)
    assert.equal(loadBook(dir).items.length, 2)
    assert.equal(loadBook(dir).items[1].knowledge_point, '二次方程')
    const due = await commands.get('wrong').handler({ rawInput: 'due', agent: { cwd: dir } })
    assert.equal(due.kind, 'success')
    const stats2 = wrongbookStats(dir)
    assert.equal(stats2.total, 2)
    assert.equal(stats2.bySubject['数学'], 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})