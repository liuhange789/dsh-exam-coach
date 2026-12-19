import { createLogger, registerCommand, registerTool, workspacePath } from './kit/host.js'
import { ERROR_TYPES, wrongbookAdd, wrongbookExplain, wrongbookGrade, wrongbookQuiz, wrongbookReview, wrongbookStats } from './core/wrongbook.js'

export const name = 'dsh-exam-coach'
export const inject = ['tools', 'commands']

const cwdOf = (exec) => exec?.agent?.workspace?.path ?? exec?.agent?.cwd ?? exec?.cwd ?? process.cwd()

export function apply(ctx) {
  const log = createLogger(ctx, name)
  const disposers = []

  disposers.push(
    registerTool(ctx, {
      name: 'wrongbook_add',
      description: 'Add a wrong answer to the workspace wrong-book (.dsh/exam-coach/wrongbook.json, .bak backup before every write). Infers subject (函数/方程 → 数学) and error_type (concept / calc / careless / reading) when omitted; schedules the first review for tomorrow.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['stem', 'correct'],
        properties: {
          stem: { type: 'string', description: 'The question text' },
          my_answer: { type: 'string', description: 'What you answered' },
          correct: { type: 'string', description: 'The correct answer' },
          subject: { type: 'string', description: 'Subject, e.g. 数学 / 英语 / 物理 (inferred when omitted)' },
          knowledge_point: { type: 'string', description: 'Knowledge point, e.g. 一次函数' },
          error_type: { type: 'string', enum: ERROR_TYPES, description: 'Why it went wrong (inferred when omitted)' },
        },
      },
      async execute(args, exec) {
        const res = wrongbookAdd(cwdOf(exec), args)
        log.info(`wrongbook_add: ${res.item.id} ${res.item.subject}/${res.item.error_type}`)
        return res.markdown
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'wrongbook_explain',
      description: 'Explain one wrong-book item: restate the question, your answer vs the correct one and three concrete correction steps tailored to the error type (concept / calc / reading / careless). Read-only.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: { id: { type: 'string', description: 'Wrong-book item id' } },
      },
      async execute(args, exec) {
        return wrongbookExplain(cwdOf(exec), args.id).markdown
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'wrongbook_quiz',
      description: 'Build a quiz from due wrong-book items (default: up to 3 questions). Questions are returned with answers hidden — grade with wrongbook_grade.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          count: { type: 'number', description: 'Number of questions, 1-10 (default 3)' },
          subject: { type: 'string', description: 'Only quiz this subject' },
          knowledge_point: { type: 'string', description: 'Only quiz items whose knowledge point contains this text' },
          due_only: { type: 'boolean', description: 'Prefer items due today (default true)' },
        },
      },
      async execute(args, exec) {
        return wrongbookQuiz(cwdOf(exec), args).markdown
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'wrongbook_grade',
      description: 'Grade quiz answers [{ id, answer }]. Correct answers double the review interval (min 1 day); wrong answers reset it to 1 day; due date = today + interval. Saves the wrong-book with a .bak backup.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['answers'],
        properties: {
          answers: {
            type: 'array',
            description: 'Your answers',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'answer'],
              properties: { id: { type: 'string' }, answer: { type: 'string' } },
            },
          },
        },
      },
      async execute(args, exec) {
        const res = wrongbookGrade(cwdOf(exec), args.answers)
        log.info(`wrongbook_grade: ${res.right}/${res.total}`)
        return res.markdown
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'wrongbook_review',
      description: 'List wrong-book items due for review on a date (default today), overdue items first. Read-only.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: { date: { type: 'string', description: 'Date YYYY-MM-DD (default today)' } },
      },
      async execute(args, exec) {
        return wrongbookReview(cwdOf(exec), { date: args.date }).markdown
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'wrongbook_stats',
      description: 'Summarize the wrong-book: totals by subject and error type, items due today, total reviews and accuracy. Read-only.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      async execute(_args, exec) {
        return wrongbookStats(cwdOf(exec)).markdown
      },
    }),
  )

  disposers.push(
    registerCommand(ctx, {
      name: 'wrong',
      description: 'Wrong-book quick actions. /wrong add <题干> || <我的答案> || <正确答案> [#知识点] | /wrong quiz [数量] [科目] | /wrong due | /wrong stats',
      input: 'add|quiz|due|stats',
      handler: async (raw, invocation) => {
        const cwd = workspacePath(invocation)
        const text = String(raw ?? '').trim()
        const sub = text.split(/\s+/)[0]
        const rest = text.slice(sub.length).trim()
        if (sub === 'add') {
          const parts = rest.split(/\s*\|\|\s*/)
          if (parts.length < 3) throw new Error('用法：/wrong add 题干 || 我的答案 || 正确答案 [#知识点]')
          const kp = /#(\S+)$/.exec(parts[2])
          const correct = kp ? parts[2].replace(/#\S+$/, '').trim() : parts[2].trim()
          return wrongbookAdd(cwd, { stem: parts[0].trim(), my_answer: parts[1].trim(), correct, knowledge_point: kp?.[1] }).markdown
        }
        if (sub === 'quiz') {
          const args = rest.split(/\s+/).filter(Boolean)
          const count = Number(args[0]) || 3
          const subject = args.slice(1).join(' ') || undefined
          return wrongbookQuiz(cwd, { count, subject }).markdown
        }
        if (sub === 'due') return wrongbookReview(cwd, {}).markdown
        if (sub === 'stats') return wrongbookStats(cwd).markdown
        throw new Error('用法：/wrong add|quiz|due|stats')
      },
    }),
  )

  return () => {
    for (const dispose of disposers) {
      try { dispose?.() } catch { /* best effort */ }
    }
  }
}