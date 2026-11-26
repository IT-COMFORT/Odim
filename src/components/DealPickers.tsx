import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TbChevronDown, TbChevronLeft, TbChevronRight, TbCheck,
  TbCalendar, TbSearch, TbUserOff
} from 'react-icons/tb';
import type { Staff } from '../api';
import { getInitials } from '../utils/initials';
import {
  UZ_MONTHS, UZ_WEEKDAYS_SHORT, addDays, dayDiff, formatDeadline,
  parseDeadline, relativeDayLabel, startOfDay, weekdayIndex
} from '../utils/deadline';

/* ------------------------------------------------------------------ */
/* Popover: fixed-position panel anchored to a trigger, flips upward   */
/* when there is no room below, closes on outside click and Escape.    */
/* Rendered into <body> so the modal's overlay/animation cannot shift  */
/* or clip it; .dm-portal re-declares the modal's colour tokens.       */
/* ------------------------------------------------------------------ */
const InPortal: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  createPortal(<div className="dm-portal">{children}</div>, document.body);

// Before it is measured the panel is transparent (not visibility:hidden),
// so an input inside it can still take focus on mount.
const UNPLACED: React.CSSProperties = { position: 'fixed', top: 0, left: 0, opacity: 0, pointerEvents: 'none' };

function usePopover(minWidth?: number) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>(UNPLACED);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    // Capture phase so Escape closes the menu without also closing the modal.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchorRef.current?.getBoundingClientRect();
      const p = popRef.current;
      if (!a || !p) return;
      const width = Math.max(minWidth || 0, a.width);
      const h = p.offsetHeight;
      const gap = 6;
      let top = a.bottom + gap;
      if (top + h > window.innerHeight - 8 && a.top - gap - h > 8) top = a.top - gap - h;
      let left = a.left;
      if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - 8 - width);
      setStyle({ position: 'fixed', top, left, width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, minWidth]);

  // Hide the panel until it has been measured and placed.
  const toggle = (onOpen?: () => void) => {
    if (open) {
      setOpen(false);
      return;
    }
    setStyle(UNPLACED);
    onOpen?.();
    setOpen(true);
  };

  return { open, setOpen, toggle, anchorRef, popRef, style };
}

/* ------------------------------------------------------------------ */
/* Stage picker                                                        */
/* ------------------------------------------------------------------ */
interface StageOption { id: string; title: string; color: string }

export const StagePicker: React.FC<{
  options: StageOption[];
  value: string;
  onChange: (id: string) => void;
}> = ({ options, value, onChange }) => {
  const { open, setOpen, toggle, anchorRef, popRef, style } = usePopover(240);
  const currentIdx = options.findIndex(o => o.id === value);
  const current = options[currentIdx];

  return (
    <div className="dm-anchor" ref={anchorRef}>
      <button
        type="button"
        className={`dm-stage ${open ? 'is-open' : ''}`}
        onClick={() => toggle()}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="dm-stage-dot" style={{ backgroundColor: current?.color || 'var(--dm-muted)' }} />
        <span>{current?.title || 'Bosqich'}</span>
        {currentIdx >= 0 && <span className="dm-stage-step">{currentIdx + 1}/{options.length}</span>}
        <TbChevronDown size={14} className="dm-chev" />
      </button>

      {open && (<InPortal>
        <div className="dm-pop" ref={popRef} style={style} role="listbox" aria-label="Bosqichlar">
          <div className="dm-pop-label">Bosqichga o'tkazish</div>
          {options.map((o, i) => (
            <button
              key={o.id}
              type="button"
              role="option"
              aria-selected={o.id === value}
              className={`dm-opt ${o.id === value ? 'is-selected' : ''}`}
              onClick={() => { onChange(o.id); setOpen(false); }}
            >
              <span
                className="dm-opt-step"
                style={o.id === value
                  ? { borderColor: o.color, background: o.color, color: '#FFFFFF' }
                  : { borderColor: o.color, color: 'var(--dm-text)' }}
              >
                {i + 1}
              </span>
              <span className="dm-opt-text">{o.title}</span>
              {o.id === value && <TbCheck size={16} className="dm-opt-check" />}
            </button>
          ))}
        </div>
      </InPortal>)}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Deadline picker (calendar + time)                                   */
/* ------------------------------------------------------------------ */
const TIME_SLOTS = ['09:00', '12:00', '15:00', '18:00'];

export const DeadlinePicker: React.FC<{
  value: string;
  onChange: (value: string) => void;
}> = ({ value, onChange }) => {
  const { open, setOpen, toggle, anchorRef, popRef, style } = usePopover(320);
  const today = startOfDay(new Date());
  const parsed = parseDeadline(value);
  const monthOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
  const [view, setView] = useState<Date>(() => monthOf(parsed?.date || today));

  const selected = parsed?.date || null;
  const time = parsed?.time || '';

  const setDate = (d: Date) => onChange(formatDeadline(d, time));
  const setTime = (t: string) => onChange(formatDeadline(selected || today, t));

  const days = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = addDays(first, -weekdayIndex(first));
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [view]);

  const rel = selected ? relativeDayLabel(selected) : '';
  const overdue = selected ? dayDiff(selected, today) < 0 : false;

  const nextMonday = addDays(today, 7 - weekdayIndex(today));
  const quick = [
    { label: 'Bugun', date: today },
    { label: 'Ertaga', date: addDays(today, 1) },
    { label: 'Dushanba', date: nextMonday },
    { label: '1 haftadan keyin', date: addDays(today, 7) }
  ];

  return (
    <div className="dm-anchor" ref={anchorRef}>
      <button
        type="button"
        className={`dm-trigger ${open ? 'is-open' : ''}`}
        onClick={() => toggle(() => setView(monthOf(parsed?.date || today)))}
        aria-haspopup="dialog"
        aria-expanded={open}
        id="dm-deadline"
      >
        <TbCalendar size={17} className="dm-trigger-icon" />
        <span className={`dm-trigger-text ${!value ? 'is-empty' : ''}`}>
          {parsed ? formatDeadline(parsed.date, parsed.time) : (value || 'Sanani tanlang')}
        </span>
        {rel && <span className={`dm-rel ${overdue ? 'is-overdue' : ''}`}>{rel}</span>}
        <TbChevronDown size={15} className="dm-chev" />
      </button>

      {open && (<InPortal>
        <div className="dm-pop dm-cal" ref={popRef} style={style} role="dialog" aria-label="Tugash muddati">
          <div className="dm-cal-quick">
            {quick.map(q => (
              <button
                key={q.label}
                type="button"
                className={`dm-quick ${selected && dayDiff(selected, q.date) === 0 ? 'is-active' : ''}`}
                onClick={() => setDate(q.date)}
              >
                {q.label}
              </button>
            ))}
          </div>

          <div className="dm-cal-head">
            <button
              type="button"
              className="dm-cal-nav"
              onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
              aria-label="Oldingi oy"
            >
              <TbChevronLeft size={16} />
            </button>
            <span>{UZ_MONTHS[view.getMonth()]} {view.getFullYear()}</span>
            <button
              type="button"
              className="dm-cal-nav"
              onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
              aria-label="Keyingi oy"
            >
              <TbChevronRight size={16} />
            </button>
          </div>

          <div className="dm-cal-grid">
            {UZ_WEEKDAYS_SHORT.map((w, i) => (
              <span key={w} className={`dm-cal-wd ${i > 4 ? 'is-weekend' : ''}`}>{w}</span>
            ))}
            {days.map(d => {
              const outside = d.getMonth() !== view.getMonth();
              const isToday = dayDiff(d, today) === 0;
              const isSel = selected ? dayDiff(d, selected) === 0 : false;
              const isPast = dayDiff(d, today) < 0;
              return (
                <button
                  key={d.toISOString()}
                  type="button"
                  className={[
                    'dm-cal-day',
                    outside && 'is-outside',
                    isToday && 'is-today',
                    isSel && 'is-selected',
                    isPast && 'is-past'
                  ].filter(Boolean).join(' ')}
                  onClick={() => setDate(d)}
                  aria-pressed={isSel}
                  aria-label={`${d.getDate()}-${UZ_MONTHS[d.getMonth()]}`}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>

          <div className="dm-cal-time">
            <span className="dm-pop-label">Vaqt</span>
            <div className="dm-cal-slots">
              {TIME_SLOTS.map(t => (
                <button
                  key={t}
                  type="button"
                  className={`dm-quick ${time === t ? 'is-active' : ''}`}
                  onClick={() => setTime(t)}
                >
                  {t}
                </button>
              ))}
              <input
                type="time"
                className="dm-time-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                aria-label="Aniq vaqt"
              />
            </div>
          </div>

          <div className="dm-cal-foot">
            <button
              type="button"
              className="dm-btn dm-btn-ghost dm-btn-sm"
              onClick={() => { onChange(''); setOpen(false); }}
            >
              Tozalash
            </button>
            {time && (
              <button type="button" className="dm-btn dm-btn-ghost dm-btn-sm" onClick={() => setTime('')}>
                Vaqtsiz
              </button>
            )}
            <button type="button" className="dm-btn dm-btn-primary dm-btn-sm" onClick={() => setOpen(false)}>
              Tayyor
            </button>
          </div>
        </div>
      </InPortal>)}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Staff picker                                                        */
/* ------------------------------------------------------------------ */
const AVATAR_TINTS = [
  ['#E3ECFB', '#2F6FDB'], ['#E0EDE7', '#2F7A5E'], ['#F5E7D9', '#A2531A'],
  ['#EEEAFB', '#6A52CC'], ['#FBE4E6', '#C2453D'], ['#E2F1F4', '#1F7A8C']
];

const tintFor = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
};

export const StaffAvatar: React.FC<{ name: string; src?: string; online?: boolean; size?: number }> = ({
  name, src, online, size = 30
}) => {
  const [bg, fg] = tintFor(name || '?');
  return (
    <span className="dm-ava" style={{ width: size, height: size, background: bg, color: fg }}>
      {src ? <img src={src} alt="" /> : getInitials(name)}
      {online !== undefined && <i className={`dm-ava-dot ${online ? 'is-on' : ''}`} />}
    </span>
  );
};

function findStaff(staff: Staff[], value: string): Staff | undefined {
  const v = (value || '').trim();
  if (!v) return undefined;
  return (
    staff.find(s => s.name === v) ||
    staff.find(s => s.name.toLowerCase() === v.toLowerCase()) ||
    (v.length <= 3 ? staff.find(s => getInitials(s.name) === v.toUpperCase()) : undefined)
  );
}

export const StaffPicker: React.FC<{
  value: string;
  staff: Staff[];
  loading: boolean;
  onChange: (name: string) => void;
}> = ({ value, staff, loading, onChange }) => {
  const { open, setOpen, toggle, anchorRef, popRef, style } = usePopover(300);
  const [query, setQuery] = useState('');
  const current = findStaff(staff, value);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff
      .filter(s => s.status !== 'inactive')
      .filter(s => !q || s.name.toLowerCase().includes(q) || (s.roleTitle || '').toLowerCase().includes(q))
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || a.name.localeCompare(b.name));
  }, [staff, query]);

  const displayName = current?.name || value;

  return (
    <div className="dm-anchor" ref={anchorRef}>
      <button
        type="button"
        id="dm-assignee"
        className={`dm-trigger dm-trigger-staff ${open ? 'is-open' : ''}`}
        onClick={() => toggle(() => setQuery(''))}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {displayName ? (
          <StaffAvatar name={displayName} src={current?.avatar} size={30} />
        ) : (
          <span className="dm-ava dm-ava-empty" style={{ width: 30, height: 30 }}><TbUserOff size={15} /></span>
        )}
        <span className="dm-trigger-stack">
          <span className={`dm-trigger-text ${!displayName ? 'is-empty' : ''}`}>{displayName || 'Xodim tanlanmagan'}</span>
          {current?.roleTitle && <span className="dm-trigger-sub">{current.roleTitle}</span>}
        </span>
        <TbChevronDown size={15} className="dm-chev" />
      </button>

      {open && (<InPortal>
        <div className="dm-pop dm-staff" ref={popRef} style={style} role="listbox" aria-label="Xodimlar">
          <div className="dm-staff-search">
            <TbSearch size={15} />
            <input
              autoFocus
              type="text"
              className="dm-search-input"
              placeholder="Ism yoki lavozim bo'yicha qidirish"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && list[0]) {
                  e.preventDefault();
                  onChange(list[0].name);
                  setOpen(false);
                }
              }}
            />
          </div>

          <div className="dm-staff-list">
            {loading && list.length === 0 ? (
              <p className="dm-pop-empty">Xodimlar yuklanmoqda...</p>
            ) : list.length === 0 ? (
              <p className="dm-pop-empty">"{query}" bo'yicha xodim topilmadi</p>
            ) : (
              list.map(s => {
                const isSel = current?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    className={`dm-opt dm-opt-staff ${isSel ? 'is-selected' : ''}`}
                    onClick={() => { onChange(s.name); setOpen(false); }}
                  >
                    <StaffAvatar name={s.name} src={s.avatar} online={s.isOnline} size={32} />
                    <span className="dm-opt-text">
                      <b>{s.name}</b>
                      <small>{s.roleTitle || s.role}</small>
                    </span>
                    {isSel ? (
                      <TbCheck size={16} className="dm-opt-check" />
                    ) : (
                      <span className="dm-opt-meta">{s.assignedDeals ?? 0} bitim</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </InPortal>)}
    </div>
  );
};
