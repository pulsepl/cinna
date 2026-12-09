import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import { useSignedUrl } from '../lib/media';

type Variant = 'primary' | 'ghost' | 'quiet' | 'danger';
export function Button({ variant = 'primary', busy, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button className={`btn ${variant} ${className}`} disabled={busy || rest.disabled} aria-busy={busy || undefined} {...rest}>
      {busy ? <span className="spinner" aria-hidden="true" /> : null}
      <span>{children}</span>
    </button>
  );
}

export function LinkButton({ to, variant = 'primary', children, external }: { to: string; variant?: Variant; children: ReactNode; external?: boolean }) {
  if (external || /^https?:|^\.\.\//.test(to)) return <a className={`btn ${variant}`} href={to} {...(/^https?:/.test(to) ? { target: '_blank', rel: 'noopener' } : {})}><span>{children}</span></a>;
  return <Link className={`btn ${variant}`} to={to}><span>{children}</span></Link>;
}

interface FieldProps { label: string; hint?: ReactNode; error?: string | null; children?: ReactNode }
/** A labelled control. The label names the control on its own; hints and errors are linked with aria-describedby. */
function FieldShell({ id, label, hint, error, children }: FieldProps & { id: string }) {
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label className="field-label" htmlFor={id}>{label}</label>
      {children}
      {error ? <span className="field-error" id={`${id}-d`} role="alert">{error}</span> : hint ? <span className="field-hint" id={`${id}-d`}>{hint}</span> : null}
    </div>
  );
}
const described = (id: string, hint: unknown, error: unknown) => (error || hint ? `${id}-d` : undefined);

export function TextInput(props: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const { label, hint, error, id: given, ...rest } = props;
  const auto = useId(); const id = given ?? auto;
  return <FieldShell id={id} label={label} hint={hint} error={error}><input id={id} {...rest} aria-invalid={error ? true : undefined} aria-describedby={described(id, hint, error)} /></FieldShell>;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps & { count?: number; max?: number }) {
  const { label, hint, error, count, max, id: given, ...rest } = props;
  const auto = useId(); const id = given ?? auto;
  return (
    <FieldShell id={id} label={label} error={error} hint={<>{hint}{max ? <span className="count">{count ?? 0}/{max}</span> : null}</>}>
      <textarea id={id} {...rest} maxLength={max} aria-invalid={error ? true : undefined} aria-describedby={`${id}-d`} />
    </FieldShell>
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement> & FieldProps & { options: { value: string; label: string }[] }) {
  const { label, hint, error, options, id: given, ...rest } = props;
  const auto = useId(); const id = given ?? auto;
  return <FieldShell id={id} label={label} hint={hint} error={error}><select id={id} {...rest} aria-describedby={described(id, hint, error)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></FieldShell>;
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const [show, setShow] = useState(false);
  const { label, hint, error, id: given, ...rest } = props;
  const auto = useId(); const id = given ?? auto;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <span className="password">
        <input id={id} {...rest} type={show ? 'text' : 'password'} aria-invalid={error ? true : undefined} aria-describedby={described(id, hint, error)} />
        <button type="button" className="reveal" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-controls={id}>{show ? 'Hide' : 'Show'}</button>
      </span>
    </FieldShell>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={`toggle-row${disabled ? ' disabled' : ''}`}>
      <div><label htmlFor={id}>{label}</label>{hint ? <p className="muted small">{hint}</p> : null}</div>
      <button id={id} type="button" role="switch" aria-checked={checked} className={`switch${checked ? ' on' : ''}`} disabled={disabled} onClick={() => onChange(!checked)}><span /></button>
    </div>
  );
}

export function Chip({ selected, onClick, children, disabled }: { selected?: boolean; onClick?: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" className={`chip${selected ? ' selected' : ''}`} aria-pressed={selected} onClick={onClick} disabled={disabled}>{selected ? <Icon name="check" size={14} /> : null}{children}</button>;
}

export function Card({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title || action ? <header className="card-head">{title ? <h2>{title}</h2> : <span />}{action}</header> : null}
      {children}
    </section>
  );
}

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={22} /></span>
      <h3>{title}</h3>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'ok' | 'warn' | 'error'; children: ReactNode }) {
  return <div className={`notice ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export const Soon = ({ children = 'Soon' }: { children?: ReactNode }) => <span className="pill">{children}</span>;
export const Spinner = ({ label = 'Loading' }: { label?: string }) => <div className="loading" role="status"><span className="spinner" aria-hidden="true" /><span>{label}…</span></div>;

export function Avatar({ path, name, size = 40 }: { path: string | null | undefined; name: string; size?: number }) {
  const url = useSignedUrl(path);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('');
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {url ? <img src={url} alt="" /> : <span aria-hidden="true">{initials || '·'}</span>}
    </span>
  );
}

export function Wordmark({ height = 18 }: { height?: number }) {
  return <img className="wordmark-img" src="../assets/wordmark.png" alt="Cinna" height={height} style={{ height }} />;
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-label={title}>
      <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function CopyButton({ text, label = 'Copy link' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button variant="ghost" type="button" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); }}>
      {done ? 'Copied' : label}
    </Button>
  );
}

export const fmtDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  iso ? new Date(iso).toLocaleDateString('en-CA', opts) : '—';
