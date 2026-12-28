import { createRequire } from 'node:module'
import { join } from 'node:path'

let cached

/**
 * Resolve the peer from the active DSH installation first. A linked checkout
 * may also see an older ambient node_modules, but request attribution must name
 * the harness that is actually running. Fall back to package-local resolution
 * for standalone use and tests without DSH_INSTALL_DIR.
 */
export function dshLlm() {
  if (cached) return cached
  const attempts = []
  if (typeof process.env.DSH_INSTALL_DIR === 'string' && process.env.DSH_INSTALL_DIR !== '') {
    attempts.push(() => createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))('@deepseek-ai/dsh-llm'))
  }
  attempts.push(() => createRequire(import.meta.url)('@deepseek-ai/dsh-llm'))
  let lastError
  for (const attempt of attempts) {
    try { cached = attempt(); return cached } catch (error) { lastError = error }
  }
  throw new Error('The DSH runtime peer @deepseek-ai/dsh-llm is not resolvable', { cause: lastError })
}

export function tryDshLlm() {
  try { return dshLlm() } catch { return undefined }
}
