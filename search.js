// Check every field, stopping once a line matches.
self.onmessage = ({
  data: { rows, query, start, regex = true, token = 0 },
}) => {
  const needle = regex ? null : query.toLowerCase()
  const pattern = regex ? new RegExp(query, 'gi') : null
  const hits = []
  rows.forEach((values, i) => {
    let found = false
    for (const value of values) {
      if (regex) {
        for (const hit of value.matchAll(pattern)) {
          if (hit[0]) {
            found = true
            break
          }
        }
      } else if (value.toLowerCase().includes(needle)) {
        found = true
      }
      if (found) break
    }
    if (found) hits.push(start + i)
  })
  self.postMessage({ hits, end: start + rows.length, token })
}
