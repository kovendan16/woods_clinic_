import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState } from 'react';

export function Switch({ checked, onChange, label, on = 'On', off = 'Off' }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}>
      <span style={{ fontWeight: 500 }}>{checked ? on : off}</span>
      <span className="track"><span className="knob" /></span>
    </button>
  );
}

export function ToggleRow({ label, hint, ...rest }) {
  return (
    <div className="toggle-row">
      <div><div style={{ fontSize: 14, fontWeight: 500 }}>{label}</div>{hint && <div className="small muted">{hint}</div>}</div>
      <Switch label={label} {...rest} />
    </div>
  );
}

export function Field({ label, id, hint, children, right }) {
  return (
    <div className="field">
      <div className="row" style={{ justifyContent: 'space-between' }}><label htmlFor={id}>{label}</label>{right}</div>
      {children}
      {hint && <span className="small muted">{hint}</span>}
    </div>
  );
}

export function Status({ value }) {
  return <span className={`status s-${value}`}>{value}</span>;
}

const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState('');
  const t = useRef(null);
  const show = useCallback((m) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(''), 2800);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---- Bulk selection for admin tables (checkbox per row + select all)

/** ids: the selectable rows currently shown. Selection drops rows that disappear (filtering, deleting). */
export function useBulkSelect(ids) {
  const [sel, setSel] = useState(() => new Set());
  const key = ids.join('|');
  useEffect(() => {
    setSel((s) => { const keep = new Set(ids.filter((id) => s.has(id))); return keep.size === s.size ? s : keep; });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = ids.filter((id) => sel.has(id)).length;
  const all = ids.length > 0 && count === ids.length;
  return {
    count, all, total: ids.length,
    has: (id) => sel.has(id),
    ids: () => ids.filter((id) => sel.has(id)),
    toggle: (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
    toggleAll: () => setSel(all ? new Set() : new Set(ids)),
    selectAll: () => setSel(new Set(ids)),
    clear: () => setSel(new Set()),
    headerRef: (el) => { if (el) el.indeterminate = count > 0 && !all; }
  };
}

const BOX = { width: 18, height: 18, accentColor: 'var(--forest)', cursor: 'pointer' };
export const SelectBox = forwardRef(function SelectBox({ label, ...rest }, ref) {
  return <input ref={ref} type="checkbox" aria-label={label} style={BOX} {...rest} />;
});

/** "3 selected · Select all N · Clear" bar with the page's own action buttons. */
export function BulkBar({ bulk, noun = 'item', children }) {
  if (!bulk.count) return null;
  return (
    <div className="panel row" role="region" aria-label="Selected items" style={{ padding: '10px 16px', gap: 12, justifyContent: 'space-between', background: '#FFF4F2', borderColor: '#F3C9C2' }}>
      <span><strong>{bulk.count}</strong> {noun}{bulk.count === 1 ? '' : 's'} selected{bulk.all ? ' (all shown)' : ''}</span>
      <span className="row" style={{ gap: 8 }}>
        {!bulk.all && <button className="mini" onClick={bulk.selectAll}>Select all {bulk.total}</button>}
        <button className="mini" onClick={bulk.clear}>Clear</button>
        {children}
      </span>
    </div>
  );
}
