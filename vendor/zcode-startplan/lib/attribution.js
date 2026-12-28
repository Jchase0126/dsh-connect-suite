/**
 * DSH request attribution for the ZCode channels.
 *
 * DSH asks every provider adapter to identify the harness on its outgoing
 * requests. ZCode's gateway also fingerprints the official client product, so
 * keep that product first and append the harness product token to the same
 * RFC 9110 User-Agent product list. Attribution is best-effort: a standalone
 * ZCode installation without the harness peer still sends its official UA.
 */
import { createRequire } from 'node:module'
import { join } from 'node:path'

let cached

/**
 * Resolve the optional DSH peer. Prefer the running installation: a linked
 * checkout can otherwise pick up an older harness from a stale ambient
 * `node_modules` (or an extracted test runtime) and report the wrong version.
 * The package-local fallback keeps plain library use and standalone tests working.
 */
function dshLlm() {
  if (cached) return cached
  const attempts = []
  if (typeof process.env.DSH_INSTALL_DIR === 'string' && process.env.DSH_INSTALL_DIR !== '') {
    attempts.push(() => createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))('@deepseek-ai/dsh-llm'))
  }
  attempts.push(() => createRequire(import.meta.url)('@deepseek-ai/dsh-llm'))
  let lastError
  for (const attempt of attempts) {
    try {
      const peer = attempt()
      if (typeof peer.userAgent !== 'function') continue
      cached = peer
      return cached
    } catch (error) {
      lastError = error
    }
  }
  throw new Error('The DSH runtime peer @deepseek-ai/dsh-llm is not resolvable', { cause: lastError })
}

/** The harness's own product token, e.g. `deepseek-harness/0.4.0-rc.1 (+url)`. */
export function dshUserAgentToken() {
  return dshLlm().userAgent()
}

/** Compose a client product and harness token without dropping either identity. */
export function composeUserAgent(clientUserAgent, harnessToken) {
  const base = typeof clientUserAgent === 'string' ? clientUserAgent.trim() : ''
  const token = typeof harnessToken === 'string' ? harnessToken.trim() : ''
  if (token === '' || /[\r\n]/.test(token)) return base
  return base === '' ? token : `${base} ${token}`
}

/** Append the running harness token to an official ZCode User-Agent. */
export function withDshAttribution(clientUserAgent) {
  let token
  try { token = dshUserAgentToken() } catch { return composeUserAgent(clientUserAgent, '') }
  return composeUserAgent(clientUserAgent, token)
}
