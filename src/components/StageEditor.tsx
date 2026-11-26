import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TbArrowUp, TbArrowDown, TbTrash, TbPlus, TbCheck, TbRotate, TbAward, TbLock
} from 'react-icons/tb';
import { api } from '../api';
import {
  type StageDef, STAGE_COLORS, STAGES_VERSION_KEY,
  defaultStagesFor, newStageId, resolveStages
} from '../utils/kanbanStages';
import './StageEditor.css';

interface Props {
  industry: string;
  industryName: string;
  actorId: string;
  canEdit: boolean;
  /** Called with the saved stage list after it loads and after each save. */
  onStagesChange?: (stages: StageDef[]) => void;
}

/** First palette colour not already used by a stage. */
const unusedColor = (list: StageDef[]) => {
  const used = new Set(list.map(s => s.color.toUpperCase()));
  return STAGE_COLORS.find(c => !used.has(c.toUpperCase())) || STAGE_COLORS[0];
};

const sameStages = (a: StageDef[], b: StageDef[]) =>
  a.length === b.length &&
  a.every((s, i) => s.id === b[i].id && s.title === b[i].title && s.color === b[i].color && s.isWon === b[i].isWon);

/** Colour swatch button with a small palette popover. */
const ColorPick: React.FC<{ value: string; disabled?: boolean; onChange: (c: string) => void; label: string }> = ({
  value, disabled, onChange, label
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="stg-color" ref={ref}>
      <button
        type="button"
        className="stg-swatch"
        style={{ background: value }}
        onClick={() => setOpen(o => !o)}
        disabled={disabled}
        aria-label={`${label}: rangni tanlash`}
        aria-expanded={open}
      />
      {open && (
        <div className="stg-palette" role="listbox" aria-label="Ranglar">
          {STAGE_COLORS.map(c => (
            <button
              key={c}
              type="button"
              role="option"
              aria-selected={c.toUpperCase() === value.toUpperCase()}
              className={`stg-palette-dot ${c.toUpperCase() === value.toUpperCase() ? 'is-active' : ''}`}
              style={{ background: c }}
              onClick={() => { onChange(c); setOpen(false); }}
              aria-label={c}
            >
              {c.toUpperCase() === value.toUpperCase() && <TbCheck size={13} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};


const StageEditor: React.FC<Props> = ({ industry, industryName, actorId, canEdit, onStagesChange }) => {
  const [saved, setSaved] = useState<StageDef[]>(() => defaultStagesFor(industry));
  const [stages, setStages] = useState<StageDef[]>(() => defaultStagesFor(industry));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newColor, setNewColor] = useState(() => unusedColor(defaultStagesFor(industry)));
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  // Reset to the selected industry's defaults while its saved stages load.
  if (loadedFor !== industry) {
    setLoadedFor(industry);
    setLoading(true);
    setSaved(defaultStagesFor(industry));
    setStages(defaultStagesFor(industry));
    setError(null);
    setNotice(null);
  }

  useEffect(() => {
    let alive = true;
    api.getKanbanStages(industry).then(res => {
      if (!alive) return;
      const list = resolveStages(industry, res.stages);
      setSaved(list);
      setStages(list);
      setCounts(res.dealCounts);
      setNewColor(unusedColor(list));
      setLoadError(!res.ok);
      setLoading(false);
      onStagesChange?.(list);
    });
    return () => { alive = false; };
    // onStagesChange is a notification callback; reloading only depends on the industry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [industry]);

  const dirty = useMemo(() => !sameStages(stages, saved), [stages, saved]);
  const isDefault = useMemo(() => sameStages(stages, defaultStagesFor(industry)), [stages, industry]);
  const editable = canEdit && !loading && !saving;

  const update = (id: string, patch: Partial<StageDef>) => {
    setStages(prev => prev.map(s => (s.id === id ? { ...s, ...patch } : s)));
    setNotice(null);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setStages(prev => {
      const next = [...prev];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
    setNotice(null);
  };

  const remove = (id: string) => {
    setStages(prev => prev.filter(s => s.id !== id));
    setNotice(null);
  };

  const setWon = (id: string) => {
    setStages(prev => prev.map(s => ({ ...s, isWon: s.id === id ? !s.isWon : false })));
    setNotice(null);
  };

  const add = () => {
    const title = newTitle.trim();
    if (!title) return;
    if (stages.length >= 20) {
      setError("Bosqichlar soni 20 tadan oshmasligi kerak.");
      return;
    }
    const stage: StageDef = { id: newStageId(stages), title: title.slice(0, 40), color: newColor, isWon: false };
    setStages(prev => {
      // New stages go before the sale stage when it is last, which is where they usually belong.
      const wonIdx = prev.findIndex(s => s.isWon);
      if (wonIdx === prev.length - 1) {
        return [...prev.slice(0, wonIdx), stage, prev[wonIdx]];
      }
      return [...prev, stage];
    });
    setNewTitle('');
    setNewColor(unusedColor([...stages, stage]));
    setError(null);
    setNotice(null);
  };

  const save = async () => {
    const empty = stages.find(s => !s.title.trim());
    if (empty) {
      setError("Bosqich nomi bo'sh bo'lishi mumkin emas.");
      return;
    }
    setSaving(true);
    setError(null);
    const clean = stages.map(s => ({ ...s, title: s.title.trim() }));
    const res = await api.saveKanbanStages(industry, actorId, clean);
    setSaving(false);
    if (!res.success) {
      setError(res.message);
      return;
    }
    setSaved(clean);
    setStages(clean);
    setNotice('Saqlandi. Bitimlar sahifasidagi kanban yangilandi.');
    try { localStorage.setItem(STAGES_VERSION_KEY, String(Date.now())); } catch { /* ignore */ }
    onStagesChange?.(clean);
  };

  const hasWon = stages.some(s => s.isWon);

  return (
    <div className="stg">
      <div className="stg-head">
        <div>
          <h4 className="stg-title">{industryName}: kanban bosqichlari</h4>
          <p className="stg-sub">Bitimlar sahifasidagi ustunlar shu tartibda chiqadi.</p>
        </div>
        {!canEdit && (
          <span className="stg-readonly"><TbLock size={14} /> Faqat administrator o'zgartira oladi</span>
        )}
      </div>

      {/* Live preview of the kanban header row */}
      <div className="stg-preview" aria-label="Kanban ko'rinishi">
        {stages.map(s => (
          <span key={s.id} className="stg-preview-pill" style={{ '--c': s.color } as React.CSSProperties}>
            <span className="stg-preview-dot" style={{ background: s.color }} />
            {s.title.trim() || 'Nomsiz'}
            <span className="stg-preview-count">{counts[s.id] || 0}</span>
          </span>
        ))}
      </div>

      {loadError && (
        <p className="stg-msg is-error">Saqlangan bosqichlarni yuklab bo'lmadi. Standart bosqichlar ko'rsatilmoqda.</p>
      )}

      <ol className="stg-list">
        {stages.map((s, idx) => {
          const n = counts[s.id] || 0;
          return (
            <li key={s.id} className={`stg-row ${s.isWon ? 'is-won' : ''}`}>
              <span className="stg-num">{idx + 1}</span>
              <ColorPick
                value={s.color}
                disabled={!editable}
                onChange={(c) => update(s.id, { color: c })}
                label={s.title}
              />
              <input
                id={`stg-title-${s.id}`}
                className="stg-input"
                value={s.title}
                maxLength={40}
                disabled={!editable}
                onChange={(e) => update(s.id, { title: e.target.value })}
                aria-label={`${idx + 1}-bosqich nomi`}
                placeholder="Bosqich nomi"
              />
              <span className="stg-count" title="Shu bosqichdagi bitimlar">{n} bitim</span>
              <button
                type="button"
                className={`stg-won ${s.isWon ? 'is-on' : ''}`}
                onClick={() => setWon(s.id)}
                disabled={!editable}
                aria-pressed={s.isWon}
                title="Bitim shu bosqichga o'tganda sotuv deb hisoblanadi"
              >
                <TbAward size={14} />
                Sotuv
              </button>
              <div className="stg-actions">
                <button
                  type="button"
                  className="stg-icon"
                  onClick={() => move(idx, -1)}
                  disabled={!editable || idx === 0}
                  aria-label="Yuqoriga"
                  title="Yuqoriga"
                >
                  <TbArrowUp size={16} />
                </button>
                <button
                  type="button"
                  className="stg-icon"
                  onClick={() => move(idx, 1)}
                  disabled={!editable || idx === stages.length - 1}
                  aria-label="Pastga"
                  title="Pastga"
                >
                  <TbArrowDown size={16} />
                </button>
                <button
                  type="button"
                  className="stg-icon is-danger"
                  onClick={() => remove(s.id)}
                  disabled={!editable || n > 0 || stages.length <= 1}
                  aria-label="O'chirish"
                  title={n > 0 ? `Bu bosqichda ${n} ta bitim bor. Avval ularni boshqa bosqichga o'tkazing.` : "Bosqichni o'chirish"}
                >
                  <TbTrash size={16} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      {canEdit && (
        <form
          className="stg-add"
          onSubmit={(e) => { e.preventDefault(); add(); }}
        >
          <ColorPick value={newColor} disabled={!editable} onChange={setNewColor} label="Yangi bosqich" />
          <input
            id="stg-new-title"
            className="stg-input"
            value={newTitle}
            maxLength={40}
            disabled={!editable}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Yangi bosqich nomi, masalan: Kredit tasdiqlandi"
            aria-label="Yangi bosqich nomi"
          />
          <button type="submit" className="stg-btn stg-btn-dark" disabled={!editable || !newTitle.trim()}>
            <TbPlus size={16} />
            Qo'shish
          </button>
        </form>
      )}

      {!hasWon && (
        <p className="stg-msg is-warn">Sotuv bosqichi tanlanmagan: bitimlar hech qachon "Sotildi" deb belgilanmaydi.</p>
      )}
      {error && <p className="stg-msg is-error" role="alert">{error}</p>}

      {canEdit && (
        <div className="stg-foot">
          <span className={`stg-status ${dirty ? 'is-dirty' : ''}`} aria-live="polite">
            {saving ? 'Saqlanmoqda...' : dirty ? "Saqlanmagan o'zgarishlar bor" : notice || "O'zgarishlar yo'q"}
          </span>
          <div className="stg-foot-actions">
            {!isDefault && (
              <button
                type="button"
                className="stg-btn stg-btn-ghost"
                onClick={() => { setStages(defaultStagesFor(industry)); setNotice(null); setError(null); }}
                disabled={!editable}
                title="Bu sohaning standart bosqichlarini qaytarish (saqlash kerak)"
              >
                <TbRotate size={16} />
                Standart
              </button>
            )}
            {dirty && (
              <button
                type="button"
                className="stg-btn stg-btn-ghost"
                onClick={() => { setStages(saved); setError(null); }}
                disabled={saving}
              >
                Bekor qilish
              </button>
            )}
            <button
              type="button"
              className="stg-btn stg-btn-dark"
              onClick={save}
              disabled={!dirty || saving || loading}
            >
              <TbCheck size={16} />
              Saqlash
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default StageEditor;
