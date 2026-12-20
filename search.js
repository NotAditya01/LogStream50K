// Check every field, including repeated hits, before allowing highlights.
self.onmessage = ({ data: { rows, query, start } }) => {
  const pattern = new RegExp(query, 'gi')
  const hits = []
  rows.forEach((values, i) => {
    let found = false
    for (const value of values) {
      for (const hit of value.matchAll(pattern)) {
        if (hit[0]) found = true
      }
    }
    if (found) hits.push(start + i)
  })
  self.postMessage({ hits, end: start + rows.length })
}
