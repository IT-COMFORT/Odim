import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { ArrowRightLeft, BellRing, CheckCheck, CircleCheck, MessageCircle, UserPlus } from 'lucide-react';
import { api, type KanbanDeal } from '../api';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/initials';
import { getStoredIndustry } from '../utils/kanbanStages';
import { parseServerDate } from '../utils/timeFormatters';
import { UZ_MONTHS } from '../utils/deadline';
import './NotificationBell.css';

type Kind = 'lead' | 'message' | 'update';

interface Notice {
  id: string;
  kind: Kind;
  title: string;
  text: string;
  at: number; // ms
  link: string;
  isSale?: boolean;
  source?: string;
}

const FILTERS: { id: 'all' | Kind; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'lead', label: 'Lidlar' },
  { id: 'message', label: 'Xabarlar' },
  { id: 'update', label: 'Bitimlar' },
];

const RECENT_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ITEMS = 60;
const SOURCE_LABEL: Record<string, string> = {
  telegram: 'Telegram',
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
};

const socketUrl = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3001'
    : window.location.origin;

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const cleanLeadText = (text: string) =>
  text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\u{FE0F}/gu, '')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean)
    .join(' · ');

const relTime = (at: number, now: number) => {
  const diff = Math.max(0, now - at);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'hozir';
  if (min < 60) return `${min} daq`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} soat`;
  const d = new Date(at);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (hours < 48) return `Kecha ${hm}`;
  return `${d.getDate()}-${UZ_MONTHS[d.getMonth()].toLowerCase()}`;
};

const dayGroup = (at: number, now: number) => {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (at >= start.getTime()) return 'Bugun';
  if (at >= start.getTime() - 86400000) return 'Kecha';
  return 'Avvalroq';
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const { currentUser, isAdmin } = useAuth();
  const userId = currentUser?.id || 'guest';
  const userName = currentUser?.name || '';
  const liveKey = `odim_notifications_${userId}`;
  const readKey = `odim_notifications_read_${userId}`;

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [fetched, setFetched] = useState<Notice[]>([]);
  const [live, setLive] = useState<Notice[]>(() => readJson<Notice[]>(liveKey, []));
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set(readJson<string[]>(readKey, [])));
  const [now, setNow] = useState(() => Date.now());
  const [ring, setRing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Reload per-user state when the signed-in user changes.
  const [loadedFor, setLoadedFor] = useState(userId);
  if (loadedFor !== userId) {
    setLoadedFor(userId);
    setLive(readJson<Notice[]>(liveKey, []));
    setReadIds(new Set(readJson<string[]>(readKey, [])));
  }

  const isMine = useCallback(
    (assignedTo?: string) => {
      if (isAdmin) return true;
      const a = (assignedTo || '').trim().toLowerCase();
      if (!a || a === 'bot') return true; // unassigned leads are for everyone
      return a === userName.toLowerCase() || a === getInitials(userName).toLowerCase();
    },
    [isAdmin, userName]
  );

  const pushLive = useCallback(
    (item: Notice) => {
      setLive(prev => {
        if (prev.some(p => p.id === item.id)) return prev;
        const next = [item, ...prev].slice(0, MAX_ITEMS);
        localStorage.setItem(liveKey, JSON.stringify(next));
        return next;
      });
      setRing(true);
    },
    [liveKey]
  );

  // Leads and deal updates from the kanban backend.
  const loadFromServer = useCallback(async () => {
    const industry = getStoredIndustry();
    const [deals, audit] = await Promise.all([
      api.getKanbanDeals(industry),
      api.getKanbanAuditHistory(undefined, industry, 80),
    ]);
    const cutoff = Date.now() - RECENT_MS;
    const byId = new Map<string, KanbanDeal>(deals.map(d => [d.id, d]));
    const items: Notice[] = [];

    for (const d of deals) {
      const at = parseServerDate(d.createdAt)?.getTime();
      if (!at || at < cutoff || !isMine(d.assignedTo)) continue;
      items.push({
        id: `lead-${d.id}`,
        kind: 'lead',
        title: d.title || 'Yangi lid',
        text: cleanLeadText(d.description || '') || 'Yangi lid qo\'shildi',
        at,
        link: '/',
      });
    }

    for (const m of audit.audit) {
      const at = parseServerDate(m.createdAt)?.getTime();
      if (!at || at < cutoff) continue;
      if (m.movedById && m.movedById === currentUser?.id) continue; // own actions are not news
      if (!isMine(byId.get(m.dealId)?.assignedTo) && !isAdmin) continue;
      items.push({
        id: `upd-${m.id}`,
        kind: 'update',
        title: m.dealTitle,
        text: m.isSale
          ? `${m.movedByName} sotuvni yakunladi`
          : `${m.movedByName}: ${m.fromColumnTitle} → ${m.toColumnTitle}`,
        at,
        link: '/',
        isSale: m.isSale,
      });
    }
    setFetched(items);
  }, [currentUser?.id, isAdmin, isMine]);

  useEffect(() => {
    // Initial load runs once the user is known; data arrives asynchronously.
    const t = setTimeout(loadFromServer, 0);
    const poll = setInterval(loadFromServer, 60000);
    return () => {
      clearTimeout(t);
      clearInterval(poll);
    };
  }, [loadFromServer]);

  // Live events: new leads and incoming Yagona inbox messages.
  useEffect(() => {
    const socket = io(socketUrl());
    socket.on('NEW_LEAD_CREATED', (lead: KanbanDeal) => {
      if (!isMine(lead.assignedTo)) return;
      pushLive({
        id: `lead-${lead.id}`,
        kind: 'lead',
        title: lead.title || 'Yangi lid',
        text: cleanLeadText(lead.description || '') || 'Yangi lid qo\'shildi',
        at: Date.now(),
        link: '/',
      });
    });
    socket.on('CHAT_MESSAGE', (msg: { id: string; chatId: string | number; name: string; text?: string; type?: string; isMe?: boolean; source?: string }) => {
      if (msg.isMe) return;
      const media = msg.type && msg.type !== 'text' ? 'Media fayl' : '';
      pushLive({
        id: `msg-${msg.id}`,
        kind: 'message',
        title: msg.name || 'Mijoz',
        text: msg.text || media || 'Yangi xabar',
        at: Date.now(),
        link: '/chat/inbox',
        source: msg.source,
      });
    });
    return () => {
      socket.disconnect();
    };
  }, [isMine, pushLive]);

  // Close on outside click / Escape; refresh relative times while open.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const tick = setInterval(() => setNow(Date.now()), 30000);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      clearInterval(tick);
    };
  }, [open]);

  const all = useMemo(() => {
    const map = new Map<string, Notice>();
    [...fetched, ...live].forEach(n => map.set(n.id, n));
    return [...map.values()].sort((a, b) => b.at - a.at).slice(0, MAX_ITEMS);
  }, [fetched, live]);

  const unread = all.filter(n => !readIds.has(n.id));
  const unreadBy = (k: 'all' | Kind) => (k === 'all' ? unread.length : unread.filter(n => n.kind === k).length);
  const visible = filter === 'all' ? all : all.filter(n => n.kind === filter);

  const saveRead = (next: Set<string>) => {
    setReadIds(next);
    // Keep only ids that still exist so the stored list does not grow forever.
    const keep = [...next].filter(id => all.some(n => n.id === id));
    localStorage.setItem(readKey, JSON.stringify(keep));
  };

  const markAllRead = () => saveRead(new Set([...readIds, ...all.map(n => n.id)]));

  const openItem = (n: Notice) => {
    if (!readIds.has(n.id)) saveRead(new Set([...readIds, n.id]));
    setOpen(false);
    navigate(n.link);
  };

  const toggle = () => {
    setOpen(o => !o);
    setNow(Date.now());
    setRing(false);
  };

  let lastGroup = '';

  return (
    <div className="ntf" ref={rootRef}>
      <button
        type="button"
        className={`control-circle-btn ntf-bell ${ring ? 'is-ringing' : ''}`}
        aria-label={`Bildirishnomalar${unread.length ? `, ${unread.length} ta yangi` : ''}`}
        aria-expanded={open}
        title="Bildirishnomalar"
        onClick={toggle}
        onAnimationEnd={() => setRing(false)}
      >
        <BellRing size={18} strokeWidth={1.9} />
        {unread.length > 0 && <span className="ntf-badge">{unread.length > 99 ? '99+' : unread.length}</span>}
      </button>

      {open && (
        <div className="ntf-panel" role="dialog" aria-label="Bildirishnomalar">
          <div className="ntf-head">
            <div className="ntf-head-title">
              <h3>Bildirishnomalar</h3>
              {unread.length > 0 && <span className="ntf-count">{unread.length} ta yangi</span>}
            </div>
            <button type="button" className="ntf-readall" onClick={markAllRead} disabled={unread.length === 0}>
              <CheckCheck size={15} strokeWidth={2} />
              Hammasini o'qish
            </button>
          </div>

          <div className="ntf-filters" role="tablist">
            {FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`ntf-filter ${filter === f.id ? 'is-active' : ''}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
                {f.id !== 'all' && unreadBy(f.id) > 0 && <span className="ntf-filter-n">{unreadBy(f.id)}</span>}
              </button>
            ))}
          </div>

          <div className="ntf-list">
            {visible.length === 0 ? (
              <div className="ntf-empty">
                <span className="ntf-empty-icon"><BellRing size={20} strokeWidth={1.8} /></span>
                <p>Hozircha bildirishnoma yo'q</p>
                <span>Yangi lid, mijoz xabari yoki bitim o'zgarishi shu yerda chiqadi.</span>
              </div>
            ) : (
              visible.map(n => {
                const group = dayGroup(n.at, now);
                const showGroup = group !== lastGroup;
                lastGroup = group;
                const isUnread = !readIds.has(n.id);
                return (
                  <div key={n.id}>
                    {showGroup && <div className="ntf-group">{group}</div>}
                    <button
                      type="button"
                      className={`ntf-item ${isUnread ? 'is-unread' : ''}`}
                      onClick={() => openItem(n)}
                    >
                      <span className={`ntf-icon is-${n.isSale ? 'sale' : n.kind}`}>
                        {n.kind === 'lead' && <UserPlus size={16} strokeWidth={2} />}
                        {n.kind === 'message' && <MessageCircle size={16} strokeWidth={2} />}
                        {n.kind === 'update' && (n.isSale ? <CircleCheck size={16} strokeWidth={2} /> : <ArrowRightLeft size={16} strokeWidth={2} />)}
                      </span>
                      <span className="ntf-body">
                        <span className="ntf-line">
                          <span className="ntf-kind">
                            {n.kind === 'lead' ? 'Yangi lid' : n.kind === 'message' ? (SOURCE_LABEL[n.source || ''] || 'Yagona inbox') : n.isSale ? 'Sotildi' : 'Bitim yangilandi'}
                          </span>
                          <span className="ntf-time">{relTime(n.at, now)}</span>
                        </span>
                        <span className="ntf-title">{n.title}</span>
                        <span className="ntf-text">{n.text}</span>
                      </span>
                      {isUnread && <span className="ntf-dot" aria-label="O'qilmagan" />}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
