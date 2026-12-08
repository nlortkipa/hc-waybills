/*
 * The goods line of a route, as the admin writes it: one product, always in tonnes. Bar code and name
 * typed in (or filled from the RS.ge product list with the section's button, and then still editable;
 * nothing is added to RS.ge's list), plus the price, line total (quantity × price unless typed in), VAT
 * type, quantity and optional additional quantity. Every shipment on the route carries it as it is.
 * A route saved before the one-product rule may still have several lines: they show folded, and all
 * but one have to be removed before it saves.
 */
import { useEffect, useState } from 'react'
import { Ban, ChevronDown, ChevronRight, ChevronUp, ListPlus, Lock, Pencil, RotateCcw, Stamp, X } from 'lucide-react'
import { Field, FormSection, Input, Select } from './ui'
import { OptionRow } from './pickers'
import { active, cx, uid, formatMoney } from '../lib/util'
import { akcizUnit, isTonne, itemAmount, RS_VAT_TYPES, tonne } from '../lib/rs'
import type { Database, ShipmentItem } from '../types'
import type { NewRouteGood } from '../api'

/** A goods line in the form: every value as typed. The unit is always tonnes. */
export interface GoodDraft {
  /** React key; stays the same while the form is open. */
  key: string
  name: string
  barCode: string
  price: string
  /** საქონლის ფასი typed in by hand; '' = quantity × price. */
  amount: string
  vatType: string
  /** Excise code id; '' = not excise goods. aTitle shows a stored code RS.ge's list doesn't have (yet). */
  aId: string
  aTitle: string
  quantity: string
  /** '' = none. */
  quantityExt: string
}

export const blankGood = (): GoodDraft => ({
  key: uid('k'),
  name: '',
  barCode: '',
  price: '',
  amount: '',
  vatType: '0',
  aId: '',
  aTitle: '',
  quantity: '',
  quantityExt: '',
})

export const toDraft = (g: ShipmentItem): GoodDraft => ({
  key: uid('k'),
  name: g.name,
  barCode: g.barCode,
  price: String(g.price),
  amount: g.amount != null ? String(g.amount) : '',
  vatType: String(g.vatType),
  aId: g.aId ? String(g.aId) : '',
  aTitle: g.aTitle ?? '',
  quantity: g.quantity ? String(g.quantity) : '',
  quantityExt: g.quantityExt ? String(g.quantityExt) : '',
})

/** The excise code of an excise line, when RS.ge's list has it: its bar code is locked to it. */
const akcizOf = (d: Database, g: GoodDraft) => (g.aId ? d.rs.akciz?.find((a) => String(a.id) === g.aId) : undefined)

/** Excise codes a route line can take: RS.ge fixes the line's unit to the code's, so only those in tonnes. */
const tonneAkciz = (d: Database) => (d.rs.akciz ?? []).filter((a) => isTonne(akcizUnit(d.rs, a)))

/** A number as typed (a comma is the decimal sign too); NaN when it isn't one, null when empty. */
const numOf = (v: string) => (v.trim() ? Number(v.trim().replace(',', '.')) : null)

/** Errors by `${key}.${field}`; empty when every line is complete. */
export function checkGoods(goods: GoodDraft[]): Record<string, string> {
  const e: Record<string, string> = {}
  const seen = new Set<string>()
  for (const g of goods) {
    const at = (f: keyof GoodDraft) => `${g.key}.${f}`
    const code = g.barCode.trim().toLowerCase()
    // RS.ge requires a bar code, a name and a unit on every goods line.
    if (!code) e[at('barCode')] = 'სავალდებულო ველი'
    else if (seen.has(code)) e[at('barCode')] = 'ეს შტრიხკოდი მარშრუტზე უკვე არის'
    seen.add(code)
    if (!g.name.trim()) e[at('name')] = 'სავალდებულო ველი'
    const price = numOf(g.price)
    if (price == null || !(price >= 0)) e[at('price')] = 'შეიყვანე 0 ან მეტი'
    const amount = numOf(g.amount)
    if (amount != null && !(amount >= 0)) e[at('amount')] = '0 ან მეტი, ან ცარიელი'
    const q = numOf(g.quantity)
    if (q == null || !(q > 0)) e[at('quantity')] = 'შეიყვანე 0-ზე მეტი'
    const ext = numOf(g.quantityExt)
    if (ext != null && !(ext > 0)) e[at('quantityExt')] = '0-ზე მეტი ან ცარიელი'
  }
  if (!goods.length) e.goods = 'მიუთითე პროდუქტი'
  else if (goods.length > 1) e.goods = 'მარშრუტზე მხოლოდ ერთი პროდუქტი შეიძლება — მოხსენი ზედმეტი'
  return e
}

/** The lines as the server takes them. Call after checkGoods passed. */
export function fromDrafts(d: Database, goods: GoodDraft[]): NewRouteGood[] {
  return goods.map((g) => {
    const a = akcizOf(d, g)
    const ext = numOf(g.quantityExt)
    const amount = numOf(g.amount)
    return {
      name: g.name.trim(),
      barCode: (a?.code ?? g.barCode).trim(),
      ...tonne(d.rs),
      price: numOf(g.price) ?? 0,
      ...(amount != null && { amount: Math.round(amount * 100) / 100 }),
      vatType: Number(g.vatType) as 0 | 1 | 2,
      ...(g.aId && { aId: Number(g.aId) }),
      quantity: Math.round((numOf(g.quantity) ?? 0) * 1000) / 1000,
      ...(ext && { quantityExt: Math.round(ext * 1000) / 1000 }),
    }
  })
}

/** A line's number, as on the waybill. */
const LineNo = ({ n }: { n: number }) => <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-500/15 text-[12px] font-semibold text-slate-600 tabular-nums">{n}</span>

const money = (v: number | null) => (v != null && v >= 0 ? `${formatMoney(v)} ₾` : '—')

export function RouteGoodsEditor({ d, goods, onChange, errors, onClearError }: { d: Database; goods: GoodDraft[]; onChange: (g: GoodDraft[]) => void; errors: Record<string, string>; onClearError: (key: string) => void }) {
  const products = active(d.products)
  const set = (key: string, patch: Partial<GoodDraft>) => {
    onChange(goods.map((g) => (g.key === key ? { ...g, ...patch } : g)))
    for (const f of Object.keys(patch)) onClearError(`${key}.${f}`)
    onClearError('goods')
  }
  const akciz = tonneAkciz(d)
  /**
   * Marks the line as excise goods, as RS.ge's own form does: the bar code becomes the excise goods
   * code, locked; the name is filled from the code (and stays editable).
   */
  const pickAkciz = (g: GoodDraft, id: string) => {
    const a = akciz.find((x) => String(x.id) === id)
    if (!a) return set(g.key, { aId: '', aTitle: '' })
    set(g.key, { aId: id, aTitle: '', barCode: a.code, name: a.title })
  }
  /** Fills the line from a product of RS.ge's list (in tonnes, whatever unit RS.ge lists it in); every field stays editable. */
  const fill = (key: string, productId: string) => {
    const p = products.find((x) => x.id === productId)
    if (!p) return
    const a = p.aId ? d.rs.akciz?.find((x) => x.id === p.aId) : undefined
    set(key, {
      // An excise product goes on the waybill under its excise goods code, as on RS.ge's form.
      barCode: a ? a.code : p.barCode,
      name: p.name,
      aId: p.aId ? String(p.aId) : '',
      aTitle: p.aId ? (a ? `${a.code} · ${a.title}` : String(p.aId)) : '',
      // The product's price, 0 when it has none: never the previous product's (the line total follows it).
      price: String(p.price ?? 0),
      amount: '',
    })
  }

  // One line is open at a time; the others fold into a summary row. A single or unfinished line starts open.
  const [openKey, setOpenKey] = useState<string | null>(() => (goods.length === 1 ? goods[0].key : (goods.find((g) => Object.keys(checkGoods([g])).length)?.key ?? null)))
  // Lines whose rarely used fields (additional quantity, excise) are shown.
  const [moreOpen, setMoreOpen] = useState<ReadonlySet<string>>(() => new Set())
  // The line whose საქონლის ფასი is being typed in by hand.
  const [editAmount, setEditAmount] = useState<string | null>(null)

  const lineBad = (key: string) => Object.keys(errors).some((k) => k.startsWith(`${key}.`) && errors[k])
  // After a failed save, the first line with a mistake opens (the open one stays if it has one).
  useEffect(() => {
    if (openKey && lineBad(openKey)) return
    const bad = goods.find((g) => lineBad(g.key))
    if (bad) setOpenKey(bad.key)
    // Only a new set of errors moves the open line.
  }, [errors])

  const remove = (key: string) => {
    const rest = goods.filter((x) => x.key !== key)
    onChange(rest)
    // The last line left stays open: it can't be folded on its own.
    if (rest.length === 1) setOpenKey(rest[0].key)
  }

  // Only a route saved with several lines (from before the one-product rule) shows this: one line always stays.
  const removeBtn = (key: string) =>
    goods.length > 1 && (
      <button type="button" onClick={() => remove(key)} className="grid size-7 shrink-0 place-items-center rounded-full text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-600" title="პროდუქტის მოხსნა" aria-label="პროდუქტის მოხსნა">
        <X className="size-4" />
      </button>
    )

  // Fills the open line from RS.ge's product list: a button of the section, not of one field, as everything on the line can come from it.
  const openGood = goods.find((g) => g.key === openKey)
  const taken = new Set(goods.filter((x) => x.key !== openKey).map((x) => x.barCode.trim().toLowerCase()))
  const picker = openGood && products.length > 0 && (
    <Select
      searchable
      rich
      icon={
        <>
          <ListPlus className="size-4" />
          RS.ge-ს სიიდან
        </>
      }
      className="flex! h-7! w-auto! gap-1.5 rounded-full! px-2.5 text-[13px] font-medium text-brand-600! hover:bg-brand-500/10!"
      aria-label="პროდუქტის არჩევა RS.ge-ს სიიდან"
      value=""
      onChange={(e) => fill(openGood.key, e.target.value)}
    >
      {products.map((x) => (
        <option key={x.id} value={x.id} label={x.name} data-search={x.barCode} disabled={taken.has(x.barCode.toLowerCase())}>
          <OptionRow
            title={x.name}
            sub={
              <>
                <span className="shrink-0 tabular-nums">{x.barCode}</span>
                {x.price != null && <span className="shrink-0 tabular-nums">· {money(x.price)}</span>}
              </>
            }
          />
        </option>
      ))}
    </Select>
  )

  return (
    <FormSection title="პროდუქტი" action={picker}>
      <div className="space-y-2">
        {goods.map((g, i) => {
          const err = (f: keyof GoodDraft) => errors[`${g.key}.${f}`]
          // Excise goods go under their excise goods code, locked as on RS.ge's form.
          const locked = akcizOf(d, g)?.code
          // საქონლის ფასი as RS.ge's form fills it: quantity × price, until one is typed in (a new quantity or price recalculates it).
          const q = numOf(g.quantity)
          const pr = numOf(g.price)
          const auto = q != null && pr != null && q >= 0 && pr >= 0 ? itemAmount({ quantity: q, price: pr }).toFixed(2) : ''
          const manual = g.amount.trim() !== ''
          const total = manual ? numOf(g.amount) : auto ? Number(auto) : null
          const bad = lineBad(g.key)

          if (openKey !== g.key) {
            // A folded line: what it is and what it comes to, in one row.
            return (
              <div key={g.key} className={cx('@container flex items-center gap-1 rounded-[12px] bg-slate-50 pr-2 transition-colors hover:bg-slate-100', bad && 'ring-2 ring-rose-500/60 ring-inset')}>
                <button type="button" onClick={() => setOpenKey(g.key)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3 text-left" aria-expanded={false}>
                  <LineNo n={i + 1} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 @lg:flex-row @lg:items-center @lg:gap-4">
                    <span className="min-w-0 flex-1">
                      <span className={cx('block truncate text-[14px] font-medium', g.name.trim() ? 'text-slate-900' : 'text-slate-400')}>{g.name.trim() || 'უსახელო პროდუქტი'}</span>
                      <span className="block truncate font-mono text-xs text-slate-500">{(locked ?? g.barCode).trim() || 'შტრიხკოდის გარეშე'}</span>
                    </span>
                    <span className="shrink-0 text-[13px] text-slate-600 tabular-nums">
                      {g.quantity.trim() || '—'} ტ × {money(pr)} <span className="font-semibold text-slate-900">= {money(total)}</span>
                    </span>
                  </span>
                  {bad && <span className="shrink-0 text-xs font-medium text-rose-600">შესასწორებელია</span>}
                  <ChevronDown className="size-4 shrink-0 text-slate-400" />
                </button>
                {removeBtn(g.key)}
              </div>
            )
          }

          const showAkciz = akciz.length > 0 || !!g.aId
          // Filled-in extras stay in view; empty ones fold away behind "მეტი".
          const extrasSet = !!g.quantityExt.trim() || !!g.aId || !!err('quantityExt')
          const extras = extrasSet || moreOpen.has(g.key)
          const toggleMore = () =>
            setMoreOpen((s) => {
              const n = new Set(s)
              if (n.has(g.key)) n.delete(g.key)
              else n.add(g.key)
              return n
            })

          const editing = manual || editAmount === g.key

          return (
            <div key={g.key} className={cx('@container overflow-hidden rounded-[12px] bg-slate-50', bad && goods.length > 1 && 'ring-2 ring-rose-500/60 ring-inset')}>
              {goods.length > 1 && (
                // Only a route saved with several lines (from before the one-product rule) has a header to fold it by.
                <div className="hairline-b flex items-center gap-2.5 py-2 pr-2 pl-3">
                  <button type="button" onClick={() => setOpenKey(null)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left" aria-expanded title="ჩაკეცვა">
                    <LineNo n={i + 1} />
                    <span className={cx('truncate text-[14px] font-semibold', g.name.trim() ? 'text-slate-900' : 'text-slate-400')}>{g.name.trim() || 'ახალი პროდუქტი'}</span>
                    <ChevronUp className="size-4 shrink-0 text-slate-400" />
                  </button>
                  {removeBtn(g.key)}
                </div>
              )}

              <div className="animate-fade-in space-y-3 p-3 sm:p-4">
                {/* What it is */}
                <div className="grid grid-cols-1 gap-3 @md:grid-cols-[minmax(0,1fr)_13rem]">
                  <Field label="დასახელება" error={err('name')}>
                    <Input value={g.name} placeholder="ღორღი 0–5 მმ" invalid={!!err('name')} onChange={(e) => set(g.key, { name: e.target.value })} />
                  </Field>
                  <Field label="შტრიხკოდი" error={err('barCode')}>
                    <Input
                      value={locked ?? g.barCode}
                      readOnly={locked != null}
                      placeholder="—"
                      title={locked != null ? 'აქციზის კოდი — იცვლება აქციზის არჩევით' : undefined}
                      suffix={locked != null ? <Lock className="size-3.5" /> : undefined}
                      className={cx('font-mono', locked != null && 'text-slate-500')}
                      invalid={!!err('barCode')}
                      onChange={(e) => set(g.key, { barCode: e.target.value })}
                    />
                  </Field>
                </div>

                {/* How much: always tonnes — the scale weighs in them and every waybill line is in them. */}
                <div className="grid grid-cols-2 gap-3 @md:max-w-sm">
                  <Field label="სავარაუდო წონა" error={err('quantity')}>
                    <Input type="text" inputMode="decimal" value={g.quantity} placeholder="0" suffix="ტ" invalid={!!err('quantity')} onChange={(e) => set(g.key, { quantity: e.target.value, amount: '' })} />
                  </Field>
                  <Field label="ფასი ტონაზე" error={err('price')}>
                    <Input type="text" inputMode="decimal" value={g.price} placeholder="0.00" suffix="₾" invalid={!!err('price')} onChange={(e) => set(g.key, { price: e.target.value, amount: '' })} />
                  </Field>
                </div>

                {/* Tax: three choices, so a segmented control rather than a pop-up. Not a <label>: a click on it would pick the first choice. */}
                <div>
                  <span className="mb-1 ml-1 block text-[12px] font-medium text-slate-600">დაბეგვრის ტიპი</span>
                  <div role="radiogroup" aria-label="დაბეგვრის ტიპი" className="grid h-11 grid-cols-3 gap-0.5 rounded-[10px] bg-fill p-[3px] sm:h-9 sm:rounded-[8px]">
                    {RS_VAT_TYPES.map((v) => {
                      const on = g.vatType === String(v.value)
                      return (
                        <button
                          key={v.value}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => set(g.key, { vatType: String(v.value) })}
                          className={cx(
                            'cursor-pointer truncate rounded-[8px] px-2 text-[14px] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-brand-500 sm:rounded-[6px] sm:text-[13px]',
                            on ? 'bg-surface font-semibold text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]' : 'font-medium text-slate-600 hover:text-slate-900',
                          )}
                        >
                          {v.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

              </div>

              {/* The line total, as on a receipt: quantity × price, or typed in by hand. */}
              <div className="hairline-t flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5 sm:px-4">
                {!extrasSet ? (
                  <button type="button" onClick={toggleMore} aria-expanded={extras} className="-ml-1.5 flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[13px] font-medium text-brand-600 transition-colors hover:bg-brand-500/10">
                    <ChevronRight className={cx('size-4 transition-transform duration-200', extras && 'rotate-90')} />
                    მეტი
                  </button>
                ) : (
                  <span />
                )}
                <div className="ml-auto flex min-w-0 items-center gap-2">
                  <span className="text-[13px] text-slate-500">საქონლის ფასი</span>
                  {editing ? (
                    <>
                      <div className="w-36">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={g.amount}
                          placeholder={auto || '0.00'}
                          suffix="₾"
                          aria-label="საქონლის ფასი"
                          autoFocus={editAmount === g.key && !manual}
                          invalid={!!err('amount')}
                          onBlur={() => setEditAmount(null)}
                          onChange={(e) => set(g.key, { amount: e.target.value })}
                        />
                      </div>
                      {manual && auto && (
                        <button type="button" onClick={() => set(g.key, { amount: '' })} className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-slate-500 transition-colors hover:bg-fill hover:text-brand-600" title={`გადათვლა: ${formatMoney(Number(auto))} ₾`} aria-label="გადათვლა">
                          <RotateCcw className="size-3.5" />
                        </button>
                      )}
                    </>
                  ) : (
                    // Worked out, not typed: plain text until it is clicked to be set by hand.
                    <button
                      type="button"
                      onClick={() => setEditAmount(g.key)}
                      title="დააჭირე ხელით შესაცვლელად"
                      className="group -mr-1.5 flex cursor-text items-center gap-1.5 rounded-[8px] px-1.5 text-[20px] leading-8 font-semibold tracking-[-0.01em] text-slate-900 tabular-nums transition-colors hover:bg-fill"
                    >
                      <Pencil className="size-3.5 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                      {auto ? `${formatMoney(Number(auto))} ₾` : <span className="font-normal text-slate-400">—</span>}
                    </button>
                  )}
                </div>
                {err('amount') && <span className="w-full text-right text-xs text-rose-600">{err('amount')}</span>}
              </div>
              {/* Rarely used: folded away under "მეტი" until needed */}
              {extras && (
                <div className="animate-fade-in grid grid-cols-1 gap-3 px-3 pb-3 sm:px-4 sm:pb-4 @md:grid-cols-[13rem_minmax(0,1fr)]">
                  <Field label="დამატებითი რაოდენობა" error={err('quantityExt')}>
                    <Input type="text" inputMode="decimal" value={g.quantityExt} placeholder="—" invalid={!!err('quantityExt')} onChange={(e) => set(g.key, { quantityExt: e.target.value })} />
                  </Field>
                  {showAkciz && (
                    <Field label="აქციზი">
                      <Select searchable rich value={g.aId} onChange={(e) => pickAkciz(g, e.target.value)}>
                        <option value="" label="არ არის აქციზური">
                          <OptionRow icon={<Ban />} title="არ არის აქციზური" />
                        </option>
                        {g.aId && !akciz.some((a) => String(a.id) === g.aId) && (
                          <option value={g.aId} label={g.aTitle || g.aId}>
                            <OptionRow icon={<Stamp />} title={g.aTitle || g.aId} />
                          </option>
                        )}
                        {akciz.map((a) => (
                          <option key={a.id} value={String(a.id)} label={`${a.code} · ${a.title}`} data-search={a.code}>
                            <OptionRow icon={<Stamp />} title={a.title} />
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {errors.goods && <p className="mt-2 ml-1 text-xs text-rose-600">{errors.goods}</p>}
    </FormSection>
  )
}
