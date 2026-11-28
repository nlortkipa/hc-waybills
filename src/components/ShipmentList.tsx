import { ChevronRight, MapPin, Truck as TruckIcon, User as UserIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { rsPending, useRsLoad } from '../api'
import { shipmentQuantity } from '../lib/rs'
import { formatDateTime, formatTonnes } from '../lib/util'
import { useLookup } from '../lib/lookup'
import type { Shipment } from '../types'
import { ShipmentBadge } from './ui'

export function ShipmentList({ rows, showCarrier }: { rows: Shipment[]; showCarrier?: boolean }) {
  const L = useLookup()
  const nav = useNavigate()
  const open = (id: string) => nav(`/shipments/${id}`)
  // Quantities and states are RS.ge's: ask for the listed waybills that aren't read yet.
  useRsLoad(rows)
  /** The quantity as RS.ge has it; '…' while it is being read. */
  const qty = (s: Shipment) => (rsPending(s) ? '…' : formatTonnes(shipmentQuantity(s)))

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto xl:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-separator text-left text-xs text-slate-500 [&>th]:font-medium">
              <th className="px-5 py-3">ზედნადები</th>
              <th className="px-3 py-3">მარშრუტი</th>
              <th className="px-3 py-3">მძღოლი / მანქანა</th>
              <th className="px-3 py-3 text-right">დეკლარირებული</th>
              <th className="px-3 py-3">სტატუსი</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {rows.map((s) => {
              const x = L.describe(s)
              return (
                <tr key={s.id} onClick={() => open(s.id)} className="cursor-pointer transition-colors hover:bg-slate-50/80">
                  <td className="px-5 py-3 whitespace-nowrap">
                    <p className="font-mono text-[13px] font-medium text-slate-900">{s.waybillNumber ?? <span className="font-sans text-slate-400">—</span>}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(s.createdAt)}</p>
                  </td>
                  <td className="min-w-40 px-3 py-3">
                    <p className="text-slate-800">{x.route}</p>
                    {showCarrier && <p className="text-xs text-slate-500">{x.carrier}</p>}
                  </td>
                  <td className="min-w-40 px-3 py-3">
                    <p className="text-slate-800">{x.driver}</p>
                    <p className="font-mono text-xs text-slate-400">{x.plate}</p>
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums text-slate-700">{qty(s)}</td>
                  <td className="px-3 py-3">
                    <ShipmentBadge s={s} />
                  </td>
                  <td className="pr-4">
                    <ChevronRight className="size-4 text-slate-300" />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Cards below xl: one column on phones, two tiles side by side from sm up */}
      <ul className="divide-y divide-separator sm:grid sm:grid-cols-2 sm:gap-3 sm:divide-y-0 sm:px-5 sm:pb-5 xl:hidden">
        {rows.map((s) => {
          const x = L.describe(s)
          return (
            <li key={s.id} className="min-w-0">
              <button
                onClick={() => open(s.id)}
                className="group flex h-full w-full items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-slate-100/70 sm:rounded-xl sm:border sm:border-separator sm:p-4 sm:hover:bg-slate-50/80"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {s.waybillNumber ? (
                        <p className="truncate font-mono text-[15px] font-semibold tracking-tight text-slate-900">{s.waybillNumber}</p>
                      ) : (
                        <p className="truncate text-[15px] font-semibold text-slate-500">ნომრის გარეშე</p>
                      )}
                      <p className="truncate text-xs text-slate-500">
                        {formatDateTime(s.createdAt)}
                        {showCarrier && ` · ${x.carrier}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[15px] font-semibold text-slate-900 tabular-nums">{qty(s)}</p>
                      <p className="hidden text-[11px] text-slate-400 sm:block">დეკლარირებული</p>
                    </div>
                  </div>

                  <div className="mt-2">
                    <ShipmentBadge s={s} />
                  </div>

                  <div className="mt-2.5 grid gap-1 text-[13px] text-slate-600">
                    <p className="flex min-w-0 items-center gap-2">
                      <MapPin className="size-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{x.route}</span>
                    </p>
                    <p className="flex min-w-0 items-center gap-2">
                      <UserIcon className="size-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{x.driver}</span>
                      {x.plate && (
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                          <TruckIcon className="size-3 text-slate-400" />
                          {x.plate}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <ChevronRight className="hidden size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 sm:block" />
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
