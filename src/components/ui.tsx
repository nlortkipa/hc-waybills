import { AlertCircle, CheckCircle2, CircleDashed, Loader2, MinusCircle, RefreshCw, Trash2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../lib/util'
import { WAYBILL_TONE, WEIGHED_LABEL, weighed } from '../lib/rs'
import { bareCls, compoundCls, inputCls, invalidCls } from './fieldStyles'
import { CodeView } from './codeView'
import type { Shipment, ShipmentStatus, StepStatus } from '../types'

/* ----------------------------- Button ----------------------------- */

type Variant = 'primary' | 'secondary' | 'secondaryBrand' | 'secondaryDanger' | 'ghost' | 'danger'
const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:brightness-110 disabled:opacity-40',
  secondary: 'bg-fill text-brand-600 hover:bg-slate-500/20 disabled:opacity-40',
  secondaryBrand: 'bg-fill text-brand-600 hover:bg-brand-500/15 disabled:opacity-40',
  secondaryDanger: 'bg-fill text-rose-600 hover:bg-rose-500/15 disabled:opacity-40',
  ghost: 'text-brand-600 hover:bg-fill disabled:opacity-40',
  danger: 'bg-rose-600 text-white hover:brightness-110 disabled:opacity-40',
}

type Size = 'sm' | 'md' | 'lg'
const buttonCls = (variant: Variant, size: Size, className?: string) =>
  cx(
    'pressable inline-flex cursor-pointer items-center justify-center gap-1.5 font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed',
    size === 'sm' && 'h-8 rounded-full px-3.5 text-[13px]',
    size === 'md' && 'h-10 rounded-[10px] px-4 text-[15px]',
    size === 'lg' && 'h-[50px] rounded-[14px] px-5 text-[17px]',
    variants[variant],
    className,
  )

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode }) {
  return (
    <button {...rest} disabled={disabled || loading} className={buttonCls(variant, size, className)}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

/** A link that looks like a Button (a button inside a link is invalid HTML). */
export function LinkButton({ to, variant = 'primary', size = 'md', icon, className, children, ...rest }: { to: string; variant?: Variant; size?: Size; icon?: ReactNode; className?: string; children?: ReactNode; 'aria-label'?: string }) {
  return (
    <Link to={to} className={buttonCls(variant, size, className)} {...rest}>
      {icon}
      {children}
    </Link>
  )
}

/** The one refresh button used everywhere: small secondary pill, spinning icon while busy. */
export function RefreshButton({ busy, onClick, disabled, children = 'განახლება', className }: { busy?: boolean; onClick: () => void; disabled?: boolean; children?: ReactNode; className?: string }) {
  return (
    <Button type="button" variant="secondaryBrand" size="sm" className={className} icon={<RefreshCw className={cx('size-3.5', busy && 'animate-spin')} />} onClick={onClick} disabled={busy || disabled}>
      {children}
    </Button>
  )
}

/** The one delete button used everywhere: same pill as RefreshButton, in red. */
export function DeleteButton({ onClick, disabled, loading, children = 'წაშლა', className }: { onClick: () => void; disabled?: boolean; loading?: boolean; children?: ReactNode; className?: string }) {
  return (
    <Button type="button" variant="secondaryDanger" size="sm" className={className} icon={<Trash2 className="size-3.5" />} onClick={onClick} disabled={disabled} loading={loading}>
      {children}
    </Button>
  )
}

/* ------------------------------ Card ------------------------------ */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-xl bg-surface', className)}>{children}</div>
}

/** A label: value line of a details list (`<dl className="divide-y divide-separator text-sm">`). `changed`: the value differs from what this app sent (the waybill was corrected on RS.ge). */
export function InfoRow({ k, v, mono, changed, sub }: { k: string; v?: string; mono?: boolean; changed?: boolean; sub?: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5">
      <dt className="min-w-0 text-slate-500 [overflow-wrap:anywhere]">
        {k}
        {sub && <span className="block font-mono text-xs text-slate-400">{sub}</span>}
      </dt>
      <dd className="ml-auto min-w-0 text-right">
        <span className={cx('[overflow-wrap:anywhere]', v ? 'text-slate-900' : 'text-slate-300', mono && 'font-mono text-[13px]')}>{v ?? '—'}</span>
        {changed && <span className="block text-xs text-amber-700">შეცვლილია RS.ge-ზე</span>}
      </dd>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em] text-slate-900 sm:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[15px] text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  )
}

/** A card with a title over a two-column form grid (settings pages). */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-5 text-sm font-semibold text-slate-900">{title}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  )
}

/* ------------------------------ Form ------------------------------ */

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 ml-1 block text-[12px] font-medium text-slate-600">{label}</span>
      {children}
      {error ? <span className="mt-1 ml-1 block text-xs text-rose-600">{error}</span> : hint ? <span className="mt-1 ml-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  )
}

/** A text field. A decimal one (an amount) is right-aligned with even-width digits; `suffix` (e.g. ₾) sits inside it. */
export function Input({ className, invalid, suffix, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; suffix?: ReactNode }) {
  const numeric = rest.inputMode === 'decimal'
  if (suffix == null) return <input {...rest} className={cx(inputCls, numeric && 'text-right tabular-nums', invalid && invalidCls, className)} />
  // The suffix takes its own room beside the text, so a long one ("ტონა") never covers it.
  return (
    <div className={cx(compoundCls, invalid && invalidCls)}>
      <input {...rest} className={cx(bareCls, 'min-w-0 flex-1 pr-1.5', numeric && 'text-right tabular-nums', className)} />
      <span className="pointer-events-none flex shrink-0 items-center pr-3 text-[16px] text-slate-500 sm:text-[14px]">{suffix}</span>
    </div>
  )
}

/** A multi-line text field that grows with what is typed, from `minRows` up to `maxRows`, then scrolls. */
export function TextArea({ className, invalid, minRows = 2, maxRows = 6, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean; minRows?: number; maxRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const cs = getComputedStyle(el)
    const line = parseFloat(cs.lineHeight) || 20
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
    el.style.height = 'auto'
    const h = Math.min(Math.max(el.scrollHeight, line * minRows + pad), line * maxRows + pad)
    el.style.height = `${h}px`
    // Only past maxRows does it scroll (a pixel of rounding is not a reason to show a scroll bar).
    el.style.overflowY = el.scrollHeight > h + 1 ? 'auto' : 'hidden'
  }, [rest.value, minRows, maxRows])
  return <textarea ref={ref} rows={minRows} {...rest} style={{ overflowY: 'hidden' }} className={cx(inputCls, 'resize-none py-2.5 leading-6 [scrollbar-width:thin] sm:py-2 sm:leading-5', invalid && invalidCls, className)} />
}

/** A group of a form: a quiet title (and an action at its trailing edge) over its fields. */
export function FormSection({ title, action, className, children }: { title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <div className="mb-1.5 flex min-h-7 items-center justify-between gap-2 px-1">
        <h3 className="text-[13px] font-semibold text-slate-500">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export { DatePicker, Select } from './pickers'

/* ----------------------------- Badges ----------------------------- */

const tone = {
  gray: 'bg-fill text-slate-600',
  blue: 'bg-brand-100 text-brand-700',
  amber: 'bg-amber-100 text-amber-700',
  green: 'bg-emerald-100 text-emerald-700',
  red: 'bg-rose-100 text-rose-700',
  violet: 'bg-violet-100 text-violet-700',
}
export type Tone = keyof typeof tone

export function Badge({ tone: t = 'gray', children, dot, pulse }: { tone?: Tone; children: ReactNode; dot?: boolean; pulse?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[3px] text-xs font-semibold', tone[t])}>
      {dot && <span className={cx('size-1.5 rounded-full bg-current', pulse && 'animate-pulse')} />}
      {children}
    </span>
  )
}

export const statusMeta: Record<ShipmentStatus, { label: string; tone: Tone; pulse?: boolean }> = {
  uploading: { label: 'იტვირთება', tone: 'blue', pulse: true },
  rs_failed: { label: 'RS.ge შეცდომა', tone: 'red' },
  saved: { label: 'შენახული', tone: WAYBILL_TONE.saved },
  uploaded: { label: 'ატვირთულია', tone: WAYBILL_TONE.active },
}

/** A shipment's state in one word: the upload's, and once on RS.ge, the waybill's there. */
export function shipmentState(s: Pick<Shipment, 'status' | 'waybillState'>): { label: string; tone: Tone; pulse?: boolean } {
  if (s.waybillState === 'cancelled') return { label: s.status === 'saved' ? 'წაშლილი' : 'გაუქმებული', tone: WAYBILL_TONE.cancelled }
  if (s.waybillState === 'closed') return { label: 'დასრულებული', tone: WAYBILL_TONE.closed }
  if (s.status === 'uploaded') return { label: 'აქტიური', tone: WAYBILL_TONE.active }
  return statusMeta[s.status]
}

/** The shipment's state, and beside it whether the scale has weighed the truck. */
export function ShipmentBadge({ s }: { s: Pick<Shipment, 'status' | 'waybillState' | 'scale' | 'weightMode'> }) {
  const m = shipmentState(s)
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={m.tone} dot pulse={m.pulse}>
        {m.label}
      </Badge>
      {weighed(s) && <Badge tone="violet">{WEIGHED_LABEL}</Badge>}
    </span>
  )
}

export function StepIcon({ status, className }: { status: StepStatus; className?: string }) {
  const c = cx('size-5', className)
  switch (status) {
    case 'ok':
      return <CheckCircle2 className={cx(c, 'text-emerald-500')} />
    case 'failed':
      return <AlertCircle className={cx(c, 'text-rose-500')} />
    case 'running':
      return <Loader2 className={cx(c, 'animate-spin text-brand-500')} />
    case 'skipped':
      return <MinusCircle className={cx(c, 'text-slate-400')} />
    default:
      return <CircleDashed className={cx(c, 'text-slate-400')} />
  }
}

/* ------------------------------ Modal ------------------------------ */

/** Centered dialog on desktop, bottom sheet on mobile. */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="animate-fade-in absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cx(
          'animate-sheet-up sm:animate-pop-in pb-safe relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[14px] bg-canvas shadow-2xl sm:rounded-[14px] sm:bg-surface',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
      >
        <div className="mx-auto mt-1.5 h-[5px] w-9 rounded-full bg-slate-400/50 sm:hidden" />
        <div className="relative flex items-center justify-center px-14 pt-3 pb-3 sm:pt-4">
          <h2 className="truncate text-[17px] font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="pressable absolute right-4 grid size-[30px] place-items-center rounded-full bg-fill text-slate-500" aria-label="დახურვა">
            <X className="size-4" strokeWidth={2.5} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4 sm:px-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-4 pt-1 pb-4 sm:px-5 [&>*]:flex-1 sm:[&>*]:flex-none">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmModal({ open, title, message, confirmLabel = 'წაშლა', onConfirm, onClose, busy, disabled }: { open: boolean; title: string; message?: ReactNode; confirmLabel?: string; onConfirm: () => void; onClose: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            გაუქმება
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={busy} disabled={disabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <div className="text-sm text-slate-600">{message}</div>}
    </Modal>
  )
}

/* ------------------------------ Misc ------------------------------ */

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="animate-fade-in flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 text-slate-400 [&>svg]:size-11 [&>svg]:stroke-[1.5]">{icon}</div>
      <p className="text-[17px] font-semibold text-slate-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-[15px] text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Widget-style stat tile with a Settings-style solid icon square. */
export function Stat({ label, value, sub, icon, accent = 'bg-brand-500' }: { label: string; value: ReactNode; sub?: ReactNode; icon: ReactNode; accent?: string }) {
  return (
    <Card className="p-4">
      <span className={cx('grid size-7 place-items-center rounded-[7px] text-white [&>svg]:size-4', accent)}>{icon}</span>
      <p className="mt-2 text-[13px] leading-tight font-semibold text-slate-500 [overflow-wrap:anywhere]">{label}</p>
      <p className="mt-2 text-[28px] leading-none font-bold whitespace-nowrap tabular-nums tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-1.5 text-[13px] leading-snug text-slate-500">{sub}</p>}
    </Card>
  )
}

export function JsonBlock({ value }: { value: unknown }) {
  return <CodeView value={value} />
}

/** Contacts-style monogram. */
export function Avatar({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cx('grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#a5abb8] to-[#858994] text-sm font-semibold uppercase text-white', className)}>{text}</span>
  )
}

/** Filter pills that wrap onto the next line when they don't fit (never scroll sideways). */
export function FilterChips<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; icon?: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div className={cx('no-scrollbar -my-1 flex gap-2 overflow-x-auto py-1 sm:flex-wrap sm:overflow-visible', className)} role="tablist">
      {options.map((o) => {
        const on = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cx('pressable flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] whitespace-nowrap transition-colors [&>svg]:size-4', on ? 'bg-brand-600 font-semibold text-white' : 'bg-surface text-slate-900 hover:bg-fill')}
          >
            {o.icon}
            {o.label}
            {o.count != null && <span className={cx('rounded-md px-1.5 text-[11px] font-medium tabular-nums', on ? 'bg-white/25 text-white' : 'bg-slate-500/15 text-slate-600')}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** iOS segmented control. */
export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx('inline-flex rounded-[9px] bg-fill p-[2px]', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-7 flex-1 rounded-[7px] px-3 text-[13px] whitespace-nowrap transition-all duration-200',
            value === o.value ? 'bg-white font-semibold text-slate-900 shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)] dark:bg-slate-400' : 'font-medium text-slate-600',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
