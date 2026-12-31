# Daily routine

This is the checklist to run every day for **Wren and the Silent Bells**.

## 1. Do today's Todoist tasks

Use the Todoist MCP tools through Code Mode (`execute`).

1. Find tasks due today:
   ```js
   await tools.Todoist["find-tasks-by-date"]({
     startDate: "today",
     daysCount: 1,
     overdueOption: "include-overdue",
     limit: 100
   })
   ```
2. For the Wren parent task, fetch its subtasks:
   ```js
   await tools.Todoist["find-tasks"]({
     parentId: "6hvPhH7gcJxxCHH4",
     limit: 100
   })
   ```
3. Do the work for each task that is due today.
4. Verify the work before completing it:
   ```bash
   npm run verify
   npm run check:server
   ```
5. Mark only verified tasks complete:
   ```js
   await tools.Todoist["complete-tasks"]({ ids: ["<task-id>", "..."] })
   ```
6. Report which tasks were completed and which remain open.

Do not mark a task complete just because time was spent on it. It must actually
be implemented, tested, and, for server changes, published or ready to publish.

## 2. Back up the project to Google Drive with rclone

Run from the project root:

```bash
cd /data/data/com.termux/files/home/Projects/watsb
TS=$(date +%Y%m%d-%H%M%S)
BK="/data/data/com.termux/files/usr/tmp/opencode/watsb-backup-$TS.tar.gz"
tar \
  --exclude='./node_modules' \
  --exclude='./server/spacetimedb/node_modules' \
  --exclude='./server/spacetimedb/target' \
  --exclude='./.git' \
  -czf "$BK" .

rclone copy "$BK" "gdrive:C Projects/watsb-backups"
rclone sync . "gdrive:C Projects/watsb" \
  --exclude 'node_modules/**' \
  --exclude 'server/spacetimedb/node_modules/**' \
  --exclude 'server/spacetimedb/target/**' \
  --exclude '.git/**'
```

Confirm the timestamped archive exists in `gdrive:C Projects/watsb-backups`
and that the mirror in `gdrive:C Projects/watsb` is current.

## 3. Export the conversation history

Export only user messages and assistant text. Exclude reasoning, tool calls,
tool results, and internal thinking. The result is a single Markdown file named
`memory.md`.

Run this from the project root:

```bash
SID="$OPENCODE_SESSION_ID"
OUT="/data/data/com.termux/files/home/Projects/memory.md"
SID="$SID" OUT="$OUT" node - <<'NODE'
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const db = new DatabaseSync(
  '/data/data/com.termux/files/home/.local/share/opencode/opencode.db',
  { readOnly: true }
);
const sid = process.env.SID;
const out = ['# Wren And The Silent Bells\n', 'Session: `' + sid + '`\n'];
let count = 0;
const rows = db.prepare(
  'select type, data from session_message where session_id = ? order by time_created, seq, id'
).all(sid);
for (const row of rows) {
  if (row.type !== 'user' && row.type !== 'assistant') continue;
  let d;
  try { d = JSON.parse(row.data); } catch { continue; }
  const texts = [];
  if (row.type === 'user') {
    if (typeof d.text === 'string' && d.text.trim()) texts.push(d.text.trim());
  } else {
    for (const c of (Array.isArray(d.content) ? d.content : [])) {
      if (c && c.type === 'text' && typeof c.text === 'string' && c.text.trim()) {
        texts.push(c.text.trim());
      }
    }
  }
  if (!texts.length) continue;
  out.push('\n---\n\n## ' + (row.type === 'user' ? 'User' : 'Assistant') + '\n\n' + texts.join('\n\n') + '\n');
  count++;
}
fs.writeFileSync(process.env.OUT, out.join(''));
console.log('exported', count, 'messages to', process.env.OUT, fs.statSync(process.env.OUT).size, 'bytes');
NODE

rclone copyto "$OUT" "gdrive:C Projects/watsb-backups/memory.md"
rclone copyto "$OUT" "gdrive:C Projects/watsb/memory.md"
```

The Markdown file contains:
- user message text;
- assistant text replies;
- no reasoning;
- no tool calls or tool output.

## 4. Final report

At the end of the day, report:

- Todoist tasks completed and still open.
- Verification commands and results.
- Backup archive name and Drive location.
- Conversation export path and message count.
