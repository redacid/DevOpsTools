import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { LoadStrategy, Task } from '../shared/types'
import { toApiUrl } from './github'
import { logger } from './logger'
import { CONFIG_DIR, getSettings } from './settings'

const TASKS_FILE = join(CONFIG_DIR, 'tasks.json')

let tasks: Task[] = []

function save(): void {
  writeFileSync(TASKS_FILE, JSON.stringify({ tasks }, null, 2))
}

/** Fills missing github.api_url from github.url. Returns true if anything changed. */
function fillApiUrls(list: Task[]): boolean {
  let changed = false
  for (const t of list) {
    if (t.install_type === 'github' && t.github?.url && !t.github.api_url) {
      t.github.api_url = toApiUrl(t.github.url)
      changed ||= !!t.github.api_url
    }
  }
  return changed
}

/** Reads tasks.json; on first run (no file) returns an empty list — UI offers to download. */
export function loadTasks(): Task[] {
  try {
    tasks = JSON.parse(readFileSync(TASKS_FILE, 'utf8')).tasks ?? []
    if (fillApiUrls(tasks)) save()
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.e('packages', `Cannot read ${TASKS_FILE}`, err)
    }
    tasks = []
  }
  return tasks
}

export const getTasks = (): Task[] => tasks

export function addTask(task: Task): void {
  if (tasks.some((t) => t.name === task.name)) {
    throw new Error(`Task "${task.name}" already exists`)
  }
  fillApiUrls([task])
  tasks.push(task)
  save()
}

/** `name` is the task's name before editing (it may be renamed). */
export function updateTask(name: string, task: Task): void {
  const i = tasks.findIndex((t) => t.name === name)
  if (i < 0) throw new Error(`Task "${name}" not found`)
  if (task.name !== name && tasks.some((t) => t.name === task.name)) {
    throw new Error(`Task "${task.name}" already exists`)
  }
  fillApiUrls([task])
  tasks[i] = task
  save()
}

export function removeTask(name: string): void {
  tasks = tasks.filter((t) => t.name !== name)
  save()
}

/** github.com/.../blob/... -> raw.githubusercontent.com/.../... */
const toRawUrl = (url: string): string =>
  url.includes('github.com') && !url.includes('raw.githubusercontent.com')
    ? url.replace('github.com', 'raw.githubusercontent.com').replace('/blob/', '/')
    : url

export async function downloadTasks(strategy: LoadStrategy): Promise<number> {
  const url = toRawUrl(getSettings().settings.tasks_url)
  logger.i('packages', `Downloading package list from ${url} (${strategy})`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const incoming: Task[] = ((await res.json()) as { tasks?: Task[] }).tasks ?? []
  const before = tasks.length

  switch (strategy) {
    case 'REPLACE_ALL':
      tasks = incoming
      break
    case 'ADD_TO_EXISTING':
      tasks = [...tasks, ...incoming]
      break
    case 'ADD_MISSING': {
      const have = new Set(tasks.map((t) => t.name))
      tasks = [...tasks, ...incoming.filter((t) => !have.has(t.name))]
      break
    }
    case 'UPDATE_AND_ADD': {
      // Remote definition wins, but keep the user's enabled flag.
      const byName = new Map(tasks.map((t, i) => [t.name, i]))
      for (const t of incoming) {
        const i = byName.get(t.name)
        if (i === undefined) tasks.push(t)
        else tasks[i] = { ...t, enabled: tasks[i].enabled }
      }
      break
    }
  }
  fillApiUrls(tasks)
  save()
  logger.i(
    'packages',
    `Downloaded ${incoming.length} packages, now ${tasks.length} (was ${before})`
  )
  return incoming.length
}
