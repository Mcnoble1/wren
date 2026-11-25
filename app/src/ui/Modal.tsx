import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

/** Close on Escape. */
export function useEscape(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose, active]);
}

/** Close when the pointer goes down outside `ref`. */
export function useOutside(ref: RefObject<HTMLElement | null>, onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    // Next tick, so the click that opened it doesn't close it.
    const t = setTimeout(() => window.addEventListener('pointerdown', h), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointerdown', h);
    };
  }, [ref, onClose, active]);
}

export function CloseButton({ onClick, label = 'Close', className = '' }: { onClick: () => void; label?: string; className?: string }) {
  return (
    <button type="button" className={`close-x ${className}`} onClick={onClick} aria-label={label} title={label}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

export function Dialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children?: ReactNode; actions?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEscape(onClose);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);
  return (
    <div className="dialog-wrap" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} ref={box} onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>{title}</h3>
          <CloseButton onClick={onClose} />
        </header>
        {children && <div className="dialog-body">{children}</div>}
        {actions && <div className="dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}

interface Ask {
  title: string;
  body?: string;
  confirm: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

/** In-app replacement for window.confirm: `const [dialog, ask] = useConfirm(); if (await ask({...})) ...` */
export function useConfirm(): [ReactNode, (o: Omit<Ask, 'resolve'>) => Promise<boolean>] {
  const [ask, setAsk] = useState<Ask | null>(null);
  const open = useCallback((o: Omit<Ask, 'resolve'>) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), []);
  const done = useCallback(
    (ok: boolean) => {
      ask?.resolve(ok);
      setAsk(null);
    },
    [ask],
  );
  const cancel = useCallback(() => done(false), [done]);
  const node = ask ? (
    <Dialog
      title={ask.title}
      onClose={cancel}
      actions={
        <>
          <button className="btn btn-ghost" onClick={cancel}>
            Cancel
          </button>
          <button className={`btn ${ask.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => done(true)} data-autofocus>
            {ask.confirm}
          </button>
        </>
      }
    >
      {ask.body && <p>{ask.body}</p>}
    </Dialog>
  ) : null;
  return [node, open];
}
