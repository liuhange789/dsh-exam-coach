# dsh-exam-coach 错题教练

**住在你工作区里的错题本，自带间隔复习。**

把做错的题记进来：自动归档、猜科目、猜错因，针对这类错误给三步纠正法；小测时答案隐藏，判分后自动安排下次复习——全部存在一个归你自己的 JSON 文件里。

- **零配置、零 API Key。** 纯本地、离线可用。
- **数据归你。** 存于 `.dsh/exam-coach/wrongbook.json`，每次写入前先备份 `wrongbook.json.bak`。
- **真间隔复习。** 答对：间隔翻倍（最少 1 天）；答错：回到 1 天；`due = 今天 + 间隔`。

## 安装

```bash
dsh plugin --profile web add dsh-exam-coach
```

## 工具

| 工具 | 作用 |
| --- | --- |
| `wrongbook_add` | 收录错题（`stem`、`my_answer`、`correct`，可选 `subject`、`knowledge_point`、`error_type`）；未填时自动识别科目（一次函数 / 二次方程 → 数学…）和错因 |
| `wrongbook_explain` | 按错因给三步纠正法，并对比答案、显示复习安排 |
| `wrongbook_quiz` | 从到期错题里抽 N 题（默认 3 题）——答案隐藏 |
| `wrongbook_grade` | 给 `[{id, answer}]` 判分，更新每题的间隔 / 熟练度 / 到期日 |
| `wrongbook_review` | 今日（或指定日期）到期清单，逾期会标注 |
| `wrongbook_stats` | 按科目、错因统计，累计复习次数与正确率 |

## 错因分类

| 类型 | 含义 |
| --- | --- |
| `calc` | 计算 / 符号错误（符号、正负、算错…） |
| `concept` | 概念、公式没掌握 |
| `reading` | 审题错误（看漏条件、看错题意） |
| `careless` | 粗心（抄错，其实会做） |

## 命令

```
/wrong add 解二次方程 x²-5x+6=0 我漏了负号 || 2 || 2 或 3 #二次方程
/wrong quiz 3 数学
/wrong due
/wrong stats
```

## 数据格式

```json
{ "version": 1, "items": [{ "id": "w_…", "subject": "数学", "knowledge_point": "二次方程",
  "error_type": "calc", "stem": "…", "my_answer": "…", "correct": "…",
  "created_at": "…", "reviews": [], "ease": 2.5, "interval": 1, "due": "YYYY-MM-DD" }] }
```

## 安全说明

- 只写 `.dsh/exam-coach/` 目录，每次覆盖前写 `.bak` 备份。
- 零依赖、不联网、无遥测。

如果它帮你从错题里学到了东西，⭐ [github.com/liuhange789/dsh-exam-coach](https://github.com/liuhange789/dsh-exam-coach)

MIT © liuhange