const { mkdirSync, renameSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const terminalId = process.env.ARMADA_TERMINAL_ID;
const inboxDir = process.env.ARMADA_HOOK_INBOX;
if (!terminalId || !inboxDir) process.exit(0);

const EVENT_KIND_BY_HOOK = {
  SessionStart: 'sessionStarted',
  UserPromptSubmit: 'promptSubmitted',
  Stop: 'turnEnded',
  Notification: 'permissionRequested',
};
const RELAYED_NOTIFICATION_TYPE = 'permission_prompt';
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_BACKGROUND_TASKS = 50;

const backgroundTaskDescriptions = (tasks) =>
  Array.isArray(tasks) ? tasks.slice(0, MAX_BACKGROUND_TASKS).map((task) => String(task?.description || task?.type || 'background task').slice(0, MAX_DESCRIPTION_LENGTH)) : [];

const eventOf = (kind, sessionId, payload) => {
  if (kind === 'sessionStarted') return { terminalId, sessionId, kind, source: payload.source };
  if (kind === 'turnEnded') return { terminalId, sessionId, kind, backgroundTasks: backgroundTaskDescriptions(payload.background_tasks) };
  return { terminalId, sessionId, kind };
};

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  const payload = JSON.parse(raw);
  const kind = EVENT_KIND_BY_HOOK[payload.hook_event_name];
  const sessionId = payload.session_id;
  if (!kind || typeof sessionId !== 'string') return;
  if (kind === 'permissionRequested' && payload.notification_type !== RELAYED_NOTIFICATION_TYPE) return;
  mkdirSync(inboxDir, { recursive: true });
  const target = join(inboxDir, `${terminalId}-${Date.now()}-${process.pid}.json`);
  writeFileSync(`${target}.tmp`, JSON.stringify(eventOf(kind, sessionId, payload)), 'utf8');
  renameSync(`${target}.tmp`, target);
});
