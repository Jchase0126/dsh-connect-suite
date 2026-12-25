/**
 * Protocol-compatible volatile config references for DSH (Cordis loader).
 *
 * DSH hot-reloads configuration fields marked `meta.volatile` without
 * restarting the plugin fiber: the loader keeps the old reference objects and
 * writes new snapshots into them through `Symbol.for('cosmokit.volatile.write')`.
 * This module implements that small protocol directly so the merged plugin
 * stays dependency-free (important for `link:` installs, which cannot resolve
 * the DSH profile's own node_modules from a source checkout).
 */

/** Shared symbol used by @deepseek-ai/cosmokit's volatile protocol. */
export const VOLATILE_WRITE = Symbol.for('cosmokit.volatile.write')

/**
 * Recursively freeze a detached copy of plain config data.
 * Functions, class instances and cycles are rejected, matching cosmokit.
 */
export function snapshot(value, ancestors = new Set()) {
  if (typeof value === 'function') throw new TypeError('volatile config cannot contain functions')
  if (value === null || typeof value !== 'object') return value
  if (ancestors.has(value)) throw new TypeError('volatile config cannot contain cycles')
  ancestors.add(value)
  try {
    if (Array.isArray(value)) return Object.freeze(value.map(item => snapshot(item, ancestors)))
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) {
      throw new TypeError('volatile config objects must be plain objects or arrays')
    }
    return Object.freeze(Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, snapshot(item, ancestors)]),
    ))
  } finally {
    ancestors.delete(value)
  }
}

/**
 * Create a stable reference holding an immutable snapshot.
 * Only the owning loader should write through `VOLATILE_WRITE`.
 */
export function createVolatile(value) {
  let current = snapshot(value)
  return Object.freeze({
    get: () => current,
    [VOLATILE_WRITE]: next => { current = next },
  })
}

/** Whether `value` is a volatile config reference. */
export function isVolatile(value) {
  return typeof value === 'object' && value !== null && VOLATILE_WRITE in value
}

/**
 * Collect volatile references and their object-key paths (useful in tests and
 * for integrations that need to inspect a resolved merged config).
 */
export function volatileEntries(value) {
  const ancestors = new Set()
  function visit(current, path) {
    if (isVolatile(current)) return [{ path, ref: current }]
    if (!current || typeof current !== 'object' || ancestors.has(current)) return []
    if (!Array.isArray(current)) {
      const proto = Object.getPrototypeOf(current)
      if (proto !== Object.prototype && proto !== null) return []
    }
    ancestors.add(current)
    try {
      return Object.entries(current).flatMap(([key, child]) => visit(child, [...path, key]))
    } finally {
      ancestors.delete(current)
    }
  }
  return visit(value, [])
}

/** Write an already validated immutable snapshot from another reference. */
export function updateVolatile(target, source) {
  target[VOLATILE_WRITE](source.get())
}
