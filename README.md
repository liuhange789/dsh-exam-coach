# dsh-exam-coach

**A wrong-answer book that lives in your workspace, with spaced repetition built in.**

Write down the questions you got wrong. Exam Coach files them, guesses the subject and why you got it wrong, explains how to fix that *kind* of mistake, quizzes you with the answers hidden, grades your answers, and schedules the next review — all in a plain JSON file you own.

- **No config, no API key.** Pure local, offline.
- **Your data stays yours.** Stored at `.dsh/exam-coach/wrongbook.json`; every write backs up to `wrongbook.json.bak` first.
- **Real spaced repetition.** Correct answer → interval doubles (min 1 day). Wrong answer → interval resets to 1 day. `due = today + interval`.

## Install

```bash
dsh plugin --profile web add dsh-exam-coach
```

## Tools

| Tool | What it does |
| --- | --- |
| `wrongbook_add` | Adds a mistake (`stem`, `my_answer`, `correct`, plus optional `subject`, `knowledge_point`, `error_type`). Auto-detects subject (一次函数 / 二次方程 → 数学 …) and error type when omitted. |
| `wrongbook_explain` | Three correction steps tailored to the error type, plus the answer comparison and review schedule. |
| `wrongbook_quiz` | Picks up to N questions (default 3) from due items — answers hidden. |
| `wrongbook_grade` | Grades `[{id, answer}]`, updates each item's interval / ease / due date. |
| `wrongbook_review` | Today's (or any date's) due list, overdue items flagged. |
| `wrongbook_stats` | Totals by subject and error type, reviews and accuracy. |

## Error types

| Type | Meaning |
| --- | --- |
| `calc` | Calculation / sign error (符号、正负、算错 …) |
| `concept` | Concept or formula not understood |
| `reading` | Misread the question (审题、看漏条件) |
| `careless` | Careless slip (抄错、粗心，答案其实一样) |

## Command

```
/wrong add 解二次方程 x²-5x+6=0 我漏了负号 || 2 || 2 或 3 #二次方程
/wrong quiz 3 数学
/wrong due
/wrong stats
```

## Data format

```json
{ "version": 1, "items": [{ "id": "w_…", "subject": "数学", "knowledge_point": "二次方程",
  "error_type": "calc", "stem": "…", "my_answer": "…", "correct": "…",
  "created_at": "…", "reviews": [], "ease": 2.5, "interval": 1, "due": "YYYY-MM-DD" }] }
```

## Safety

- Writes only inside `.dsh/exam-coach/`, with a `.bak` backup before each overwrite.
- Zero dependencies, no network, no telemetry.

If Exam Coach helped you learn from the mistake, ⭐ [github.com/liuhange789/dsh-exam-coach](https://github.com/liuhange789/dsh-exam-coach)

MIT © liuhange