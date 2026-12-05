/** Appended to the system prompt of new chats while the `taskFile` preference is on. */
export const TASK_FILE_NAME = 'TASKS.md'

export const TASK_FILE_PROMPT = [
  `Task file: when the user asks for work that takes more than one step, keep a checklist in ${TASK_FILE_NAME} at the project root.`,
  'Before you start, add a section with a dated heading (YYYY-MM-DD) and a one-line summary of the request, then the steps as "- [ ]" items.',
  'Tick each step "- [x]" as soon as it is done, add steps you discover, and when you stop, note anything left open or blocked and the next step.',
  'Keep earlier sections as they are. Skip the file for questions, explanations and one-step changes.'
].join(' ')
