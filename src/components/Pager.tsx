import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Button, Select } from './ui'

/** Rows per page to choose from; the first is the default, as on rs.ge. */
const PAGE_SIZES = [10, 20, 50, 100]
/** One page size for every list, remembered in this browser. */
const SIZE_KEY = 'pageSize'

function savedSize() {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY))
    return PAGE_SIZES.includes(n) ? n : PAGE_SIZES[0]
  } catch {
    return PAGE_SIZES[0]
  }
}

/** Page numbers to show (0-based): first, last and two around the current one; -1 is a gap. */
function pageList(cur: number, pages: number) {
  const out: number[] = []
  for (let n = 0; n < pages; n++) {
    if (n === 0 || n === pages - 1 || Math.abs(n - cur) <= 2) out.push(n)
    else if (out.at(-1) !== -1) out.push(-1)
  }
  return out
}

/**
 * Splits `rows` into pages, as on rs.ge. A change of `resetKey` (the filters) goes back to the first page.
 * Returns the rows of the current page and the pager to show under them.
 */
export function usePaging<T>(rows: T[], resetKey: string) {
  const [pageNo, setPageNo] = useState(0)
  const [size, setSize] = useState(savedSize)
  const [key, setKey] = useState(resetKey)
  if (key !== resetKey) {
    setKey(resetKey)
    setPageNo(0)
  }
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const cur = Math.min(pageNo, pages - 1)
  const changeSize = (n: number) => {
    setSize(n)
    setPageNo(0)
    try {
      localStorage.setItem(SIZE_KEY, String(n))
    } catch {
      /* not remembered */
    }
  }
  const goTo = (n: number) => {
    setPageNo(n)
    // On a phone the pager is far below the top of the list: start the new page from the top.
    if (window.matchMedia('(max-width: 1023px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return {
    page: rows.slice(cur * size, (cur + 1) * size),
    pager: <Pager count={rows.length} size={size} pages={pages} cur={cur} onSize={changeSize} onPage={goTo} />,
  }
}

function Pager({ count, size, pages, cur, onSize, onPage }: { count: number; size: number; pages: number; cur: number; onSize: (n: number) => void; onPage: (n: number) => void }) {
  return (
    <div className="hairline-t flex flex-wrap items-center justify-between gap-2 p-3">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Select aria-label="ჩანაწერი გვერდზე" value={size} onChange={(e) => onSize(Number(e.target.value))} className="w-20">
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
        <span className="tabular-nums">
          {count} ჩანაწერი / {pages} გვერდი
        </span>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1">
          <Button variant="ghost" size="sm" aria-label="წინა გვერდი" icon={<ChevronLeft className="size-4" />} disabled={cur === 0} onClick={() => onPage(cur - 1)} />
          {pageList(cur, pages).map((n, k) =>
            n < 0 ? (
              <span key={`gap${k}`} className="px-1 text-sm text-slate-400">
                …
              </span>
            ) : (
              <Button key={n} variant={n === cur ? 'secondary' : 'ghost'} size="sm" aria-current={n === cur ? 'page' : undefined} onClick={() => onPage(n)} className="min-w-9 tabular-nums">
                {n + 1}
              </Button>
            ),
          )}
          <Button variant="ghost" size="sm" aria-label="შემდეგი გვერდი" icon={<ChevronRight className="size-4" />} disabled={cur === pages - 1} onClick={() => onPage(cur + 1)} />
        </div>
      )}
    </div>
  )
}
