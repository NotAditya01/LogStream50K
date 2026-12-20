import { generate } from './generator.js'

const $ = (selector) => document.querySelector(selector)
const view = $('#viewport')
const space = $('#space')
const slice = $('#slice')
let height = 30
let regexMode = false,
  lastRegexMode = false,
  pattern = null,
  error = ''
let worker,
  timer,
  searchTimer = 0,
  scanToken = 0,
  scanned = 0,
  busy = false
let matchSet = new Set()
const pool = Array.from({ length: 60 }, () => {
  const row = document.createElement('button')
  for (let i = 0; i < 5; i++) row.append(document.createElement('span'))
  return row
})

let logs = [],
  filtered = [],
  matches = []
let level = 'All levels',
  query = '',
  selected = -1,
  selectedId = null
let following = true,
  target = null,
  frame = 0,
  total = 0
const fields = (log) => [
  String(log.id),
  log.time,
  log.level,
  log.service,
  log.message,
]
const format = (n) => n.toLocaleString('en-US')
const buckets = Array(60).fill(0)
let second = 0

function index(log) {
  if (level !== 'All levels' && log.level !== level) return
  filtered.push(log)
}

function append(time) {
  const log = generate(++total, time)
  logs.push(log)
  index(log)
  const now = Math.floor(time / 1000)
  if (now !== second) {
    const gap = Math.max(0, Math.min(60, now - second))
    buckets.splice(0, gap)
    buckets.push(...Array(gap).fill(0))
    second = now
  }
  if (log.level === 'ERROR') buckets[59]++
}

function chart() {
  const ctx = $('canvas').getContext('2d')
  ctx.clearRect(0, 0, 360, 90)
  ctx.strokeStyle = '#ff9086'
  ctx.lineWidth = 3
  ctx.beginPath()
  const scale = 82 / Math.max(5, ...buckets)
  buckets.forEach((count, i) => ctx.lineTo(i * 6.08, 86 - count * scale))
  ctx.stroke()
  $('#errors').textContent = buckets[58]
}

// Only run a pattern on the page after the worker has checked that line.
function highlight(cell, value, matched) {
  if (!matched) {
    cell.textContent = value
    return
  }
  cell.replaceChildren()
  let start = 0
  for (const hit of value.matchAll(pattern)) {
    if (!hit[0]) continue
    const mark = document.createElement('mark')
    mark.textContent = hit[0]
    cell.append(value.slice(start, hit.index), mark)
    start = hit.index + hit[0].length
  }
  cell.append(value.slice(start))
}

function scan() {
  if (!worker || busy || scanned >= filtered.length) return
  busy = true
  const token = scanToken
  const end = Math.min(scanned + 2500, filtered.length)
  worker.postMessage({
    query,
    start: scanned,
    regex: regexMode,
    token,
    rows: filtered.slice(scanned, end).map(fields),
  })
  timer = setTimeout(() => {
    if (token !== scanToken) return
    stopScan()
    error = 'Pattern too slow'
    matches = []
    matchSet.clear()
    selected = -1
    selectedId = null
    schedule()
  }, 1500)
}

function stopScan() {
  scanToken++
  clearTimeout(timer)
  worker?.terminate()
  worker = null
  busy = false
  scanned = 0
}

function prepareSearch() {
  stopScan()
  matchSet.clear()
  error = ''
  pattern = null
  if (!query) return
  if (!regexMode) {
    pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  } else {
    try {
      pattern = new RegExp(query, 'gi')
    } catch {
      error = 'Invalid regex'
      return
    }
  }
  const job = new Worker('./search.js')
  worker = job
  job.onmessage = ({ data }) => {
    if (job !== worker || data.token !== scanToken) return
    clearTimeout(timer)
    busy = false
    scanned = data.end
    for (const i of data.hits) {
      matches.push(i)
      matchSet.add(i)
      if (
        selected < 0 &&
        selectedId !== null &&
        filtered[i]?.id === selectedId
      ) {
        selected = matches.length - 1
      }
    }
    if (selected < 0 && selectedId !== null && data.end >= filtered.length) {
      selectedId = null
    }
    schedule()
    scan()
  }
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(render)
}

function render() {
  frame = 0
  const previousHeight = height
  height = parseInt(getComputedStyle(view).getPropertyValue('--row'), 10)
  if (!following && previousHeight !== height && target === null)
    target = (view.scrollTop * height) / previousHeight
  const size = view.clientHeight
  const full = filtered.length * height
  const bottom = Math.max(0, full - size)
  const top = following
    ? bottom
    : Math.max(0, Math.min(bottom, target ?? view.scrollTop))
  space.style.height = full + 'px'
  if (following || target !== null) view.scrollTop = top
  target = null

  const first = Math.floor(top / height)
  const count = Math.min(60, filtered.length, Math.ceil(size / height) + 10)
  const start = Math.max(
    0,
    Math.min(
      first - Math.floor((count - Math.ceil(size / height)) / 2),
      filtered.length - count,
    ),
  )
  slice.style.transform = 'translateY(' + start * height + 'px)'
  // Rotate the pool so a one-line scroll only changes one row's text.
  while (slice.children.length > count) slice.lastChild.remove()
  if (count && slice.firstChild === pool[(start + 59) % 60])
    slice.firstChild.remove()
  for (let i = start; i < start + count; i++) {
    const row = pool[i % 60]
    const log = filtered[i]
    const matched = matchSet.has(i)
    if (row.log !== log || row.pattern !== pattern || row.matched !== matched) {
      fields(log).forEach((value, j) =>
        highlight(row.children[j], value, matched),
      )
      row.log = log
      row.pattern = pattern
      row.matched = matched
      row.className = 'log-row ' + log.level
    }
    row.classList.toggle('current', matches[selected] === i)
    const slot = slice.children[i - start]
    if (slot !== row) {
      if (!row.isConnected && slice.children.length >= count)
        slice.lastChild.remove()
      slice.insertBefore(row, slice.children[i - start] || null)
    }
  }
  $('#total').textContent = format(total)
  $('#filtered').textContent = format(filtered.length)
  $('#nodes').textContent = slice.childElementCount + ' / 60'
  const position = selected < 0 ? '' : format(selected + 1) + ' / '
  const summary = matches.length
    ? position +
      format(matches.length) +
      (matches.length === 1 ? ' match' : ' matches')
    : busy && scanned === 0
      ? 'Searching…'
      : 'No matches'
  $('output').textContent = error || (query ? summary : '')
  $('output').classList.toggle(
    'warn',
    !!error || (!!query && !matches.length && (!busy || scanned > 0)),
  )
  $('input').setAttribute('aria-invalid', String(!!error))
  $('#next').disabled = $('#prev').disabled = !matches.length
  $('#latest').hidden = following
  $('#mode').textContent = following ? 'Following latest' : 'Reading history'
}

function applySearch() {
  clearTimeout(searchTimer)
  searchTimer = 0
  const nextQuery = $('input').value
  if (
    nextQuery === query &&
    regexMode === lastRegexMode &&
    (worker || !nextQuery || error)
  ) {
    return
  }
  lastRegexMode = regexMode
  query = nextQuery
  matches = []
  selected = -1
  selectedId = null
  prepareSearch()
  scan()
  schedule()
}

function rebuild(preserveSelection = false) {
  clearTimeout(searchTimer)
  searchTimer = 0
  const keepId = preserveSelection ? selectedId : null
  filtered = []
  matches = []
  selected = -1
  selectedId = keepId
  query = $('input').value
  lastRegexMode = regexMode
  prepareSearch()
  logs.forEach(index)
  scan()
  schedule()
}

function prune() {
  const removed = logs.splice(0, 10000)
  const dropped = removed.filter(
    (log) => level === 'All levels' || log.level === level,
  ).length
  if (!following) target = Math.max(0, view.scrollTop - dropped * height)
  if (!dropped) return
  const keepId =
    selectedId ??
    (selected >= 0 ? (filtered[matches[selected]]?.id ?? null) : null)
  filtered.splice(0, dropped)
  const nextMatches = []
  const nextHits = new Set()
  let nextSelected = -1
  for (const oldIdx of matches) {
    if (oldIdx < dropped) continue
    const newIdx = oldIdx - dropped
    if (keepId !== null && filtered[newIdx]?.id === keepId) {
      nextSelected = nextMatches.length
    }
    nextMatches.push(newIdx)
    nextHits.add(newIdx)
  }
  matches = nextMatches
  matchSet = nextHits
  selected = nextSelected
  const mayStillScan =
    keepId !== null &&
    nextSelected < 0 &&
    filtered.length > 0 &&
    keepId >= filtered[0].id &&
    worker !== null
  selectedId = nextSelected >= 0 || mayStillScan ? keepId : null
  if (worker) {
    scanToken++
    clearTimeout(timer)
    busy = false
    scanned = Math.max(0, scanned - dropped)
  }
}

function jump(direction) {
  if (searchTimer) applySearch()
  if (!matches.length) return
  if (selected < 0) selected = direction > 0 ? -1 : 0
  selected = (selected + direction + matches.length) % matches.length
  selectedId = filtered[matches[selected]]?.id ?? null
  following = false
  target =
    matches[selected] * height -
    Math.floor(view.clientHeight / height / 2) * height
  schedule()
}

// Keep the pressed row still until click, even with a fast live feed.
let pressing = false
slice.onpointerdown = () => {
  pressing = true
  following = false
  schedule()
}
function release() {
  pressing = false
}
window.addEventListener('pointerup', release)
window.addEventListener('pointercancel', release)

view.onscroll = () => {
  if (!pressing && target === null)
    following = view.scrollHeight - view.clientHeight - view.scrollTop <= 1
  schedule()
}
view.addEventListener(
  'wheel',
  (event) => {
    if (event.deltaY < 0 && view.scrollTop > 0) following = false
  },
  { passive: true },
)
new ResizeObserver(schedule).observe(view)
$('#latest').onclick = () => {
  following = true
  selected = -1
  selectedId = null
  schedule()
}
document.querySelectorAll('nav > button').forEach((button) => {
  button.onclick = () => {
    $('nav [aria-pressed=true]').setAttribute('aria-pressed', 'false')
    button.setAttribute('aria-pressed', 'true')
    level = button.textContent
    following = true
    rebuild()
  }
})
$('input').oninput = () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(applySearch, 120)
}
$('#regex').onclick = () => {
  regexMode = !regexMode
  $('#regex').setAttribute('aria-pressed', String(regexMode))
  applySearch()
  $('input').focus()
}
$('input').onkeydown = (event) => {
  if (event.key === 'Enter') jump(event.shiftKey ? -1 : 1)
}
$('#next').onclick = () => jump(1)
$('#prev').onclick = () => jump(-1)

const end = Date.now()
for (let i = 49999; i >= 0; i--) append(end - i * 40)
chart()
schedule()

let paused = false
let due = performance.now() + 40
function tick() {
  if (paused) return
  const now = performance.now()
  if (now < due) return
  // Avoid replaying hours of missed ticks after a laptop sleeps.
  due = Math.max(due, now - 1000)
  while (due <= now) {
    append(Date.now() - (now - due))
    due += 40
  }
  if (logs.length > 100000) {
    prune()
  }
  scan()
  chart()
  schedule()
}
setInterval(tick, 20)
$('#pause').onclick = () => {
  paused = !paused
  due = performance.now() + 40
  $('#pause').textContent = paused ? '▷ Resume' : 'Ⅱ  Pause'
  $('#status').textContent = paused ? 'Paused' : 'Live · 25/s'
}

const dialog = $('dialog')
let inspected
slice.onclick = (event) => {
  const row = event.target.closest('.log-row')
  if (!row) return
  inspected = row.log
  $('#title').textContent = 'Line ' + inspected.id
  $('#meta').textContent = [
    inspected.time + ' UTC',
    inspected.level,
    inspected.service,
  ].join(' · ')
  $('#message').textContent = inspected.message
  $('#feedback').textContent = ''
  following = false
  schedule()
  dialog.showModal()
}
$('#copy').onclick = async () => {
  const line = fields(inspected).join('  ')
  try {
    await navigator.clipboard.writeText(line)
    $('#feedback').textContent = 'Copied'
  } catch {
    $('#message').textContent = line
    window.getSelection().selectAllChildren($('#message'))
    $('#feedback').textContent = 'Select Copy or press Ctrl+C'
  }
}
