import type { CarrierRoute, RouteWaybill, RsSettings, Shipment, ShipmentWaybill } from '../types.ts'

/** Plate number compared the way RS.ge stores it: AA-123-BB = AA123BB. */
export const plateKey = (v: string) => v.replace(/[^A-Za-z0-9]/g, '').toUpperCase()

/** A goods line's total (AMOUNT): the one typed in, else quantity × price, to the tetri — as RS.ge's form fills it. */
export const itemAmount = (g: { quantity: number; price: number; amount?: number }) => g.amount ?? Math.round(g.quantity * g.price * 100) / 100

/** The shipment's quantity as RS.ge has it (once the waybill is there), else as typed; 0 while RS.ge's copy isn't read. */
export const shipmentQuantity = (s: Shipment) => s.rsRemote?.quantity ?? s.quantity ?? 0

/**
 * Badge tone of a waybill's state, shared by every list that shows one (the main tab and the RS.ge tab):
 * loud only for what needs attention, gray once nothing more will happen to it.
 */
export const WAYBILL_TONE = {
  saved: 'amber',
  active: 'green',
  withCarrier: 'blue',
  closed: 'gray',
  cancelled: 'gray',
} as const

/** Label and badge tone of an RS.ge waybill status. */
export const RS_STATUS: Record<number, { label: string; tone: (typeof WAYBILL_TONE)[keyof typeof WAYBILL_TONE] }> = {
  0: { label: 'შენახული', tone: WAYBILL_TONE.saved },
  1: { label: 'აქტიური', tone: WAYBILL_TONE.active },
  2: { label: 'დასრულებული', tone: WAYBILL_TONE.closed },
  8: { label: 'გადამზიდავთან', tone: WAYBILL_TONE.withCarrier },
  [-1]: { label: 'წაშლილი', tone: WAYBILL_TONE.cancelled },
  [-2]: { label: 'გაუქმებული', tone: WAYBILL_TONE.cancelled },
}

/** UNIT_ID meaning "other": the unit name is then sent in UNIT_TXT. */
export const RS_UNIT_OTHER = 99
/** Used until the connection loads the real unit list from RS.ge. */
export const FALLBACK_UNITS = [{ id: RS_UNIT_OTHER, name: 'სხვა' }]

/** RS.ge's units, always with "other" (99) among them. */
export const rsUnits = (rs: RsSettings) => (rs.units.some((u) => u.id === RS_UNIT_OTHER) ? rs.units : [...rs.units, ...FALLBACK_UNITS])

/**
 * The unit an excise code fixes on a goods line, as RS.ge's own form locks it: RS.ge's unit of that
 * name, else "other" with the excise list's unit name (e.g. ღერი, which RS.ge's unit list doesn't have).
 */
export function akcizUnit(rs: RsSettings, a: { unit: string }) {
  const name = a.unit.trim()
  const unit = rsUnits(rs).find((u) => u.id !== RS_UNIT_OTHER && u.name.trim() === name)
  return unit ? { unitId: unit.id, unitTxt: unit.name } : { unitId: RS_UNIT_OTHER, unitTxt: name }
}

/**
 * The one unit this app writes: tonnes. RS.ge's own ტონა unit when its list has one, otherwise "other"
 * named ტონა. Every product, route line and waybill line is in it (the scale weighs in tonnes too).
 */
export function tonne(rs: RsSettings): { unitId: number; unitTxt: string } {
  const u = rsUnits(rs).find((x) => x.id !== RS_UNIT_OTHER && /^ტონ/.test(x.name.trim()))
  return u ? { unitId: u.id, unitTxt: u.name } : { unitId: RS_UNIT_OTHER, unitTxt: 'ტონა' }
}

/** Whether a unit is tonnes (RS.ge's or "other" named so). */
export const isTonne = (u: { unitId: number; unitTxt: string }) => /^ტონ/.test(u.unitTxt.trim())

/**
 * TRANS_ID საავტომობილო: the transport type of every waybill this app writes. With it RS.ge's შიდა
 * გადაზიდვა form asks only for ტრანსპორტირების ხარჯი (the seller pays it).
 */
export const RS_TRANS_CAR = 1

/** VAT_TYPE of a goods line. */
export const RS_VAT_TYPES = [
  { value: 0, label: 'ჩვეულებრივი' },
  { value: 1, label: 'ნულოვანი' },
  { value: 2, label: 'დაუბეგრავი' },
] as const

/** Settings for a fresh install: nothing filled in yet. */
export function defaultRsSettings(): RsSettings {
  return {
    su: '',
    sellerUnId: null,
    sellerUserId: null,
    sellerTin: '',
    sellerName: '',
    units: [],
  }
}

/**
 * What is still missing before a waybill can be sent. Empty array = ready.
 * The server enforces it; the admin screen shows the same list.
 */
export function rsMissing(rs: RsSettings, opts: { hasCreds: boolean }): string[] {
  const out: string[] = []
  // Connecting fills in the seller (also the buyer: every waybill is შიდა გადაზიდვა).
  if (!opts.hasCreds || !rs.sellerTin) out.push('სერვისის მომხმარებელი და პაროლი')
  return out
}

/** RS.ge's names of its waybill types. This app writes only 1 (შიდა გადაზიდვა); the others show on older shipments and on RS.ge's lists. */
const WAYBILL_TYPE_NAMES: Record<number, string> = { 1: 'შიდა გადაზიდვა', 2: 'ტრანსპორტირებით', 3: 'ტრანსპორტირების გარეშე', 4: 'დისტრიბუცია', 5: 'უკან დაბრუნება', 6: 'ქვე-ზედნადები' }

/** Label of any RS.ge waybill type, also the ones this app doesn't write. */
export const waybillTypeLabel = (t?: number) => WAYBILL_TYPE_NAMES[t ?? 0] ?? (t ? `ტიპი ${t}` : '—')

/** Types with no transport (older shipments only): no driver, truck or end address (RS.ge wants the end = the start). */
export const noTransport = (t: number) => t === 3

/** RS.ge accepts a start of transport at most this far ahead (code -1038). */
export const MAX_DEFER_MS = 3 * 86400_000

/**
 * The waybill of a shipment on this route: always შიდა გადაზიდვა (the buyer is the seller) by
 * საავტომობილო transport, with the route's transport cost and comment.
 */
export function waybillDefaults(route?: RouteWaybill): ShipmentWaybill {
  return {
    type: 1,
    buyerTin: '',
    buyerName: '',
    buyerForeign: false,
    transportCost: route?.transportCost ?? 0,
    receptionInfo: '',
    receiverInfo: '',
    comment: route?.comment ?? '',
  }
}

/** A shipment's waybill options; shipments from before they were kept get them from the settings. */
export const shipmentWaybill = (s: Pick<Shipment, 'waybill'>, route?: CarrierRoute): ShipmentWaybill => s.waybill ?? waybillDefaults(route)

/** Whether a shipment can still be changed: not while uploading, not once cancelled or invoiced (a completed waybill is corrected). */
/**
 * The truck was weighed: the scale reported the real weight for the order it holds, or the waybill was
 * corrected with the real weight by hand (რეალური წონა on the edit form).
 */
export const weighed = (s: Pick<Shipment, 'scale' | 'weightMode'>) => s.weightMode === 'real' || (!!s.scale && s.scale.action !== 'D' && s.scale.weight != null)

/** The weighed status label, shown beside the waybill's state. */
export const WEIGHED_LABEL = 'აწონილია'

export const editable = (s: Pick<Shipment, 'waybillState' | 'invoiceId' | 'status'>) =>
  s.waybillState !== 'cancelled' && !s.invoiceId && (s.status === 'rs_failed' || s.status === 'saved' || s.status === 'uploaded')
