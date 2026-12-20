// Local sample feed. Each call returns one event for the inspector.
const messages = {
  INFO: [
    'gateway|GET /v1/catalog 200 OK',
    'worker|Processed thumbnail batch',
    'auth|Session refreshed',
    'billing|Invoice synced',
    'cdn|GET /assets/banner.webp 304',
  ],
  WARN: [
    'cache|Cache miss on product lookup',
    'worker|Retry scheduled for slow job',
    'gateway|Request approaching timeout',
  ],
  ERROR: [
    'billing|Payment provider timeout',
    'gateway|Upstream returned 502',
    'worker|Import failed on invalid record',
  ],
  DEBUG: [
    'cache|Evicted expired keys',
    'auth|Checking session expiry',
    'db|Query plan loaded',
    'worker|Queue depth sampled',
  ],
}

export function generate(id, timestamp) {
  const p = Math.random()
  const level =
    p < 0.07 ? 'ERROR' : p < 0.22 ? 'WARN' : p < 0.47 ? 'DEBUG' : 'INFO'
  const choices = messages[level]
  const [service, detail] =
    choices[Math.floor(Math.random() * choices.length)].split('|')
  const time = new Date(timestamp).toISOString().slice(11, 23)
  const message = detail + '  ·  req_' + id.toString(16).padStart(6, '0')
  return { id, time, level, service, message }
}
