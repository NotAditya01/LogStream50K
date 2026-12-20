# LogStream 50K

LogStream opens with 50,000 server logs and adds 25 more every second. You can scroll back to investigate a request while new logs keep coming in.

From the project folder, run `python -m http.server 8764` and open [localhost:8764](http://localhost:8764). There are no packages to install.

The [challenge brief](https://geekhaven-scriptwars-2026.vercel.app/tasks/logstream-50k) mentions a starter file, but I couldn't find a download link. I wrote [generator.js](generator.js) to produce sample logs at the specified rate. The inspector calls `generate(id, timestamp)` every 40 ms. When a tab wakes up, it catches up on at most one second of missed logs.

## Try it

Select WARN and search for `timeout`. Press Enter to jump to the next match or Shift + Enter to go back. The graph still counts errors across all levels. The number beside it shows how many occurred in the last full second.

Click a line to read the full message. Copy log includes the message along with the line number, UTC time, level and service. Press Escape to close the details, then click Jump to Latest to follow the feed again.

To find timeouts and 502 responses together, select All levels, turn on Regex and enter `timeout|502`.

![Searching the live feed for timeouts and 502 responses](desktop.png)

[See the phone layout](mobile.png)

Each line counts once, even if several fields match. I skip empty matches and show a warning for invalid patterns. A worker in [search.js](search.js) checks up to 2,500 lines at a time. The inspector stops the search if a batch takes longer than 1.5 seconds.

## How do I keep the page at 60 rows or fewer when you zoom out?

I create 60 `.log-row` buttons once in [app.js](app.js). When you scroll, `render()` reuses them. For example, rows at indices 12 and 72 both use button 12 because I pick each button with `pool[i % 60]`.

The scrollbar represents the full filtered list. Its spacer is one row high for each entry, 30 pixels on desktop or 58 on narrow screens. I divide `scrollTop` by that height and round down to find the first visible row. Then I include a few extra rows around the visible ones and move the group down by `start * height` pixels.

The viewport tops out at 1,740 CSS pixels. Even at the smaller row height, that's 58 full rows, leaving room for partial rows at the edges. I also cap the number of buttons in use at 60.

I batch updates with `requestAnimationFrame` and only change a button's text when its log, search pattern or match status changes. I build highlights from text nodes and `<mark>` elements so the browser treats log messages as plain text.

## How do I tell when you've scrolled up?

While `following` is true, `render()` scrolls to the bottom as logs arrive. The scroll handler allows a one-pixel margin for rounding, so those updates keep the feed pinned. Scrolling up with the mouse wheel clears `following` immediately. For keyboard, touch and scrollbar input, the handler checks how far you are from the bottom.

Jump to Latest switches tracking back on. Pause stops new logs from coming in.

### Where does Next Match land after filtering?

Say you select WARN. If a timeout is the 43rd warning, its index is 42, regardless of its original line number. With 11 full rows visible on desktop, `jump()` leaves five rows above it and sets `scrollTop` to `(42 - 5) * 30`, or 1,110 pixels. Near either end, it stops at the scroll limit.

That works because `index()` checks the level before adding rows to `filtered`. Both keyword and regex searches run in the [search.js](search.js) worker over batches of 2,500 filtered rows, with input debounced by 120 ms so typing does not rescan the full list on every keystroke.

Once the history grows past 100,000 logs, I drop the oldest 10,000 entries, shift the filtered list and match indices, and keep the selected match by its log ID as long as that entry is still in memory. Total logs keeps counting everything received. Filtered count only includes entries still in memory.