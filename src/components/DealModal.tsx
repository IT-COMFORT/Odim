import React, { useState, useEffect } from 'react';
import {
  TbX, TbClock, TbAward, TbCheck, TbTrash,
  TbHourglass, TbArrowRight, TbTag
} from 'react-icons/tb';
import { api, type DealStageHistoryItem, type Staff } from '../api';
import { StagePicker, DeadlinePicker, StaffPicker } from './DealPickers';
import { useAuth } from '../context/AuthContext';
import { formatDurationUz, formatDateTimeUz, getElapsedSeconds } from '../utils/timeFormatters';
import './DealModal.css';

interface Task {
  id: string;
  title: string;
  description: string;
  assignedTo: string;
  deadline: string;
  price: string;
  lastUpdated: string;
  color: string;
  columnId: string;
  industry?: string;
  enteredColumnAt?: string;
  createdAt?: string;
  totalDurationSeconds?: number;
  lastMoveDurationSeconds?: number;
  transitionsCount?: number;
  isSold?: boolean;
  soldAt?: string;
  soldById?: string;
  soldByName?: string;
  saleDurationSeconds?: number;
}

interface ColumnInfo {
  id: string;
  title: string;
  color: string;
}

interface DealModalProps {
  task: Task;
  columns?: { [key: string]: ColumnInfo };
  columnOrder?: string[];
  onClose: () => void;
  onSave: (task: Task) => void;
  onDelete: (taskId: string) => void;
  onOpenHistory?: (task: Task) => void;
  /** Stage marked "Sotuv" in Tizim konstruktori; defaults to the last stage. */
  wonStageId?: string;
}

const DEFAULT_STAGES: Record<string, { title: string; color: string }> = {
  'col-1': { title: 'Lid keldi', color: '#AE00FF' },
  'col-2': { title: 'Test-drayv', color: '#002BFF' },
  'col-3': { title: 'Qaror qabul qilish', color: '#F59E0B' },
  'col-4': { title: 'Shartnoma', color: '#00FF2B' },
  'col-5': { title: 'Mashina topshirildi', color: '#10B981' }
};

const DealModal: React.FC<DealModalProps> = ({
  task,
  columns,
  columnOrder,
  onClose,
  onSave,
  onDelete,
  wonStageId
}) => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'details' | 'history'>('details');
  const [editedTask, setEditedTask] = useState<Task>(task);
  const [historyList, setHistoryList] = useState<DealStageHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loadingStaff, setLoadingStaff] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    api.getStaff()
      .then(list => { if (mounted) setStaff(list); })
      .catch(e => console.error('Error fetching staff:', e))
      .finally(() => { if (mounted) setLoadingStaff(false); });
    return () => { mounted = false; };
  }, []);
  const [currentElapsed, setCurrentElapsed] = useState<number>(() => getElapsedSeconds(task.enteredColumnAt));

  // Escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Fetch deal stage history
  useEffect(() => {
    let mounted = true;
    const fetchHistory = async () => {
      setLoadingHistory(true);
      try {
        const data = await api.getDealStageHistory(task.id);
        if (mounted) setHistoryList(data);
      } catch (e) {
        console.error('Error fetching deal history:', e);
      } finally {
        if (mounted) setLoadingHistory(false);
      }
    };
    fetchHistory();
    return () => { mounted = false; };
  }, [task.id]);

  // Live timer for stage elapsed seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentElapsed(getElapsedSeconds(editedTask.enteredColumnAt));
    }, 10000);
    return () => clearInterval(timer);
  }, [editedTask.enteredColumnAt]);

  const stageMap = columns || DEFAULT_STAGES;
  const currentStageInfo = stageMap[editedTask.columnId] || {
    title: editedTask.columnId || 'Bosqich',
    color: editedTask.color || '#002BFF'
  };

  const stageOptions = columnOrder && columns
    ? columnOrder.map(colId => columns[colId] || { id: colId, title: colId, color: '#002BFF' })
    : Object.entries(stageMap).map(([id, info]) => ({ id, title: info.title, color: info.color }));

  const handleStageChange = (newColId: string) => {
    const targetInfo = stageMap[newColId];
    setEditedTask(prev => ({
      ...prev,
      columnId: newColId,
      color: targetInfo ? targetInfo.color : prev.color
    }));
  };

  const update = (patch: Partial<Task>) => setEditedTask(prev => ({ ...prev, ...patch }));

  const handleMarkAsSold = async () => {
    const nowIso = new Date().toISOString();
    const activeStaffId = currentUser?.id || 'st-1';
    const activeStaffName = currentUser?.name || 'Diyor Karimov';
    const currentDur = getElapsedSeconds(editedTask.enteredColumnAt);
    const newTotal = (editedTask.totalDurationSeconds || 0) + currentDur;

    const finalStage = stageOptions.find(s => s.id === wonStageId) || stageOptions[stageOptions.length - 1];
    const finalColumnId = finalStage?.id || 'col-5';
    const finalColumnTitle = finalStage?.title || 'Muvaffaqiyatli topshirildi';

    const updated: Task = {
      ...editedTask,
      columnId: finalColumnId,
      color: stageMap[finalColumnId]?.color || '#10B981',
      isSold: true,
      soldAt: nowIso,
      soldById: activeStaffId,
      soldByName: activeStaffName,
      saleDurationSeconds: newTotal,
      totalDurationSeconds: newTotal,
      lastMoveDurationSeconds: currentDur,
      lastUpdated: 'Hozir'
    };

    setEditedTask(updated);
    onSave(updated);

    try {
      await api.recordDealMove({
        deal_id: updated.id,
        deal_title: updated.title,
        from_column_id: editedTask.columnId,
        from_column_title: currentStageInfo.title,
        to_column_id: finalColumnId,
        to_column_title: finalColumnTitle,
        moved_by_id: activeStaffId,
        moved_by_name: activeStaffName,
        duration_seconds: currentDur,
        total_deal_seconds: newTotal,
        is_sold: true,
        industry: editedTask.industry || 'avtosalon'
      });
      const fresh = await api.getDealStageHistory(updated.id);
      setHistoryList(fresh);
    } catch (e) {
      console.error('Failed to record sale move:', e);
    }
  };

  const totalTimeSeconds = (editedTask.totalDurationSeconds || 0) + currentElapsed;

  return (
    <div className="dm-overlay" onClick={onClose}>
      <div
        className="dm"
        role="dialog"
        aria-modal="true"
        aria-label={editedTask.title || 'Bitim'}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: title, stage, timing */}
        <header className="dm-head">
          <div className="dm-head-main">
            <input
              type="text"
              className="dm-title"
              value={editedTask.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder="Bitim nomi"
              aria-label="Bitim nomi"
            />
            <div className="dm-meta">
              <StagePicker
                options={stageOptions}
                value={editedTask.columnId}
                onChange={handleStageChange}
              />

              {editedTask.isSold ? (
                <span className="dm-chip dm-chip-success">
                  <TbAward size={14} />
                  Sotildi · {formatDurationUz(editedTask.saleDurationSeconds || editedTask.totalDurationSeconds || 0)}
                </span>
              ) : (
                <>
                  <span className="dm-chip" title="Joriy bosqichda o'tgan vaqt">
                    <TbClock size={14} />
                    Bosqichda: <b>{formatDurationUz(currentElapsed)}</b>
                  </span>
                  <span className="dm-chip" title="Bitim ochilgandan beri">
                    <TbHourglass size={14} />
                    Jami: <b>{formatDurationUz(totalTimeSeconds)}</b>
                  </span>
                </>
              )}
            </div>
          </div>
          <button type="button" className="dm-icon-btn" onClick={onClose} title="Yopish (Esc)" aria-label="Yopish">
            <TbX size={18} />
          </button>
        </header>

        {/* Tabs */}
        <nav className="dm-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'details'}
            className={`dm-tab ${activeTab === 'details' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('details')}
          >
            Ma'lumotlar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            className={`dm-tab ${activeTab === 'history' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Tarix
            {historyList.length > 0 && <span className="dm-tab-count">{historyList.length}</span>}
          </button>
        </nav>

        {/* Body */}
        <div className="dm-body">
          {activeTab === 'details' ? (
            <div className="dm-grid">
              <div className="dm-col">
                <div className="dm-field">
                  <label htmlFor="dm-price">Summa</label>
                  <div className="dm-input-icon">
                    <TbTag size={16} />
                    <input
                      id="dm-price"
                      type="text"
                      className="dm-input"
                      value={editedTask.price}
                      onChange={(e) => update({ price: e.target.value })}
                      placeholder="380 000 000 so'm"
                    />
                  </div>
                </div>

                <div className="dm-field">
                  <label htmlFor="dm-deadline">Tugash muddati</label>
                  <DeadlinePicker
                    value={editedTask.deadline}
                    onChange={(deadline) => update({ deadline })}
                  />
                </div>

                <div className="dm-field">
                  <label htmlFor="dm-assignee">Mas'ul xodim</label>
                  <StaffPicker
                    value={editedTask.assignedTo}
                    staff={staff}
                    loading={loadingStaff}
                    onChange={(assignedTo) => update({ assignedTo })}
                  />
                </div>
              </div>

              <div className="dm-col">
                <div className="dm-field dm-field-grow">
                  <label htmlFor="dm-notes">Mijoz va eslatma</label>
                  <textarea
                    id="dm-notes"
                    className="dm-input dm-textarea"
                    value={editedTask.description}
                    onChange={(e) => update({ description: e.target.value })}
                    placeholder="Mijoz ismi, telefon raqami, nimani so'radi..."
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="dm-history">
              {loadingHistory ? (
                <p className="dm-empty">Tarix yuklanmoqda...</p>
              ) : historyList.length === 0 ? (
                <div className="dm-empty">
                  <TbClock size={28} />
                  <p>Bitim hali boshqa bosqichga o'tkazilmagan.</p>
                </div>
              ) : (
                <ol className="dm-timeline">
                  {/* API returns newest first */}
                  {historyList.map((item, idx) => (
                    <li key={item.id || idx} className="dm-tl-item">
                      <span
                        className="dm-tl-dot"
                        style={{ backgroundColor: stageMap[item.toColumnId]?.color || 'var(--dm-muted)' }}
                      />
                      <div className="dm-tl-body">
                        <div className="dm-tl-row">
                          <span className="dm-tl-from">{item.fromColumnTitle || "Boshlang'ich"}</span>
                          <TbArrowRight size={13} />
                          <b>{item.toColumnTitle}</b>
                          {item.isSale && (
                            <span className="dm-chip dm-chip-success dm-chip-sm"><TbAward size={12} /> Sotuv</span>
                          )}
                          <span className="dm-tl-dur" title="Oldingi bosqichda o'tgan vaqt">
                            <TbClock size={12} /> {formatDurationUz(item.durationSeconds)}
                          </span>
                        </div>
                        <div className="dm-tl-meta">
                          {formatDateTimeUz(item.createdAt)} · {item.movedByName || 'Foydalanuvchi'}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>

        {/* Footer: one set of actions for the whole modal */}
        <footer className="dm-foot">
          {confirmDelete ? (
            <div className="dm-confirm">
              <span>Bitim o'chirilsinmi?</span>
              <button
                type="button"
                className="dm-btn dm-btn-danger"
                onClick={() => { onDelete(editedTask.id); onClose(); }}
              >
                Ha, o'chirish
              </button>
              <button type="button" className="dm-btn dm-btn-ghost" onClick={() => setConfirmDelete(false)}>
                Yo'q
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="dm-btn dm-btn-ghost dm-btn-delete"
              onClick={() => setConfirmDelete(true)}
            >
              <TbTrash size={16} />
              O'chirish
            </button>
          )}

          <div className="dm-foot-right">
            {!editedTask.isSold && (
              <button type="button" className="dm-btn dm-btn-outline" onClick={handleMarkAsSold}>
                <TbAward size={16} />
                Sotuv deb yakunlash
              </button>
            )}
            <button type="button" className="dm-btn dm-btn-ghost" onClick={onClose}>
              Bekor qilish
            </button>
            <button type="button" className="dm-btn dm-btn-primary" onClick={() => onSave(editedTask)}>
              <TbCheck size={16} />
              Saqlash
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default DealModal;
