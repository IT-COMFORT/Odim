import { useState } from 'react';
import { api } from '../../api';
import {
  RiTelegramFill,
  RiCheckDoubleLine,
  RiAlertLine,
  RiLoader4Line,
  RiCloseLine,
  RiEyeLine,
  RiEyeOffLine,
  RiArrowRightLine,
  RiCheckLine,
  RiExternalLinkLine,
  RiChat1Line,
  RiBroadcastLine,
  RiInformationLine
} from 'react-icons/ri';
import './IntegrationsModals.css';

interface Props {
  onSuccess: (channelTitle: string, botUsername: string) => void;
  onClose: () => void;
}

export default function TelegramWizardModal({ onSuccess, onClose }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [botToken, setBotToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [connectionMode, setConnectionMode] = useState<'bot' | 'channel'>('bot');
  const [channelInput, setChannelInput] = useState('');
  const [targetColumn, setTargetColumn] = useState('col-1');
  const [autoLead, setAutoLead] = useState(true);
  const [syncMessages, setSyncMessages] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [validatedBot, setValidatedBot] = useState<{ id: number; username: string; firstName: string } | null>(null);
  const [verifiedChannel, setVerifiedChannel] = useState<{ id: string; title: string; username: string; canPostMessages: boolean } | null>(null);

  // Step 1: Validate Bot Token via Telegram getMe
  const handleValidateBot = async () => {
    const cleanToken = botToken.trim();
    if (!cleanToken) {
      setError('Iltimos, @BotFather dan olingan Telegram Bot Tokenini kiriting');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.validateTelegramBot(cleanToken);
      if (res.ok && res.bot) {
        setValidatedBot(res.bot);
        setStep(2);
      } else {
        setError(res.message || 'Bot tokeni yaroqsiz. Qaytadan tekshirib ko\'ring.');
      }
    } catch {
      setError('Server bilan aloqa xatosi. Qaytadan urinib ko\'ring.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify Channel Admin Rights (if channel mode selected)
  const handleVerifyChannel = async () => {
    if (connectionMode === 'bot') {
      // In direct bot mode, channel verification is not needed
      setStep(3);
      return;
    }

    const cleanChannel = channelInput.trim();
    if (!cleanChannel) {
      setError('Iltimos, Telegram kanal @username yoki havolasini kiriting');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.verifyTelegramChannel(botToken.trim(), cleanChannel);
      if (res.ok && res.channel) {
        setVerifiedChannel(res.channel);
        setStep(3);
      } else {
        setError(res.message || 'Kanal huquqlarini tekshirib bo\'lmadi. Bot kanal admini ekanligini tekshiring.');
      }
    } catch {
      setError('Server bilan aloqa xatosi.');
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Finish & Save
  const handleFinishConnection = async () => {
    if (!validatedBot) return;

    try {
      setLoading(true);
      setError(null);
      const channelTitle = connectionMode === 'channel' && verifiedChannel?.title
        ? verifiedChannel.title
        : `Shaxsiy Bot (@${validatedBot.username})`;

      const res = await api.connectTelegram({
        bot_token: botToken.trim(),
        bot_username: `@${validatedBot.username}`,
        bot_name: validatedBot.firstName,
        mode: connectionMode,
        channel_id: verifiedChannel?.id || '',
        channel_username: verifiedChannel?.username || '',
        channel_title: channelTitle,
        target_column: targetColumn,
        auto_lead: autoLead,
        sync_messages: syncMessages
      });

      if (res.success) {
        onSuccess(channelTitle, `@${validatedBot.username}`);
      } else {
        setError(res.message || 'Ulanishni saqlashda xatolik yuz berdi');
      }
    } catch {
      setError('Server xatosi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="odim-modal-backdrop" onClick={onClose}>
      <div className="odim-telegram-modal" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="tg-modal-header">
          <div className="tg-brand-badge">
            <RiTelegramFill size={26} color="#0088cc" />
            <div>
              <h3>Telegram Ulagichi</h3>
              <p>Mijozlar bilan aloqa va yangi lidlarni avtomatik qabul qilish</p>
            </div>
          </div>
          <button className="modal-close-x" onClick={onClose} title="Yopish">
            <RiCloseLine size={20} />
          </button>
        </div>

        {/* Wizard Steps Stepper Bar */}
        <div className="tg-wizard-steps-bar">
          <div className={`step-node ${step >= 1 ? 'active' : ''} ${step > 1 ? 'done' : ''}`}>
            <span className="step-num">{step > 1 ? <RiCheckLine size={13} /> : '1'}</span>
            <span className="step-lbl">Bot Token</span>
          </div>
          <div className={`step-line ${step >= 2 ? 'active' : ''}`} />
          <div className={`step-node ${step >= 2 ? 'active' : ''} ${step > 2 ? 'done' : ''}`}>
            <span className="step-num">{step > 2 ? <RiCheckLine size={13} /> : '2'}</span>
            <span className="step-lbl">Rejim & Kanal</span>
          </div>
          <div className={`step-line ${step >= 3 ? 'active' : ''}`} />
          <div className={`step-node ${step === 3 ? 'active' : ''}`}>
            <span className="step-num">3</span>
            <span className="step-lbl">Sozlamalar</span>
          </div>
        </div>

        {error && (
          <div className="selector-modal-error" style={{ margin: '14px 20px 0' }}>
            <RiAlertLine size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: BOT TOKEN */}
        {step === 1 && (
          <div className="tg-step-content">
            <div className="wizard-callout-info" style={{ display: 'flex', gap: '10px', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '12px 14px', marginBottom: '16px' }}>
              <RiInformationLine size={20} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '13px', color: '#0369a1', lineHeight: '1.45' }}>
                <strong>Bot Tokenini qanday olish mumkin?</strong>
                <p style={{ margin: '4px 0 6px' }}>
                  Telegramda rasmiy <b>@BotFather</b> ga o'tib, <code>/newbot</code> yoki <code>/token</code> buyrug'ini yuboring va berilgan HTTP API tokenni nusxalab oling.
                </p>
                <a
                  href="https://t.me/BotFather"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0284c7', fontWeight: 600, textDecoration: 'none' }}
                >
                  <span>@BotFather ni Telegramda ochish</span>
                  <RiExternalLinkLine size={13} />
                </a>
              </div>
            </div>

            <label className="tg-field-label" style={{ fontWeight: 600, fontSize: '13px', color: '#334155', display: 'block', marginBottom: '6px' }}>
              Telegram Bot Token:
            </label>
            <div className="tg-input-wrap">
              <input
                type={showToken ? 'text' : 'password'}
                placeholder="Masalan: 8862096129:AAElvj7naYtnhehF66GgFBua_12tngCbd34"
                value={botToken}
                onChange={e => {
                  setBotToken(e.target.value);
                  setError(null);
                }}
                className="tg-modal-input"
                autoFocus
              />
              <button
                type="button"
                className="tg-eye-btn"
                onClick={() => setShowToken(!showToken)}
                title={showToken ? "Tokenni yashirish" : "Tokenni ko'rsatish"}
              >
                {showToken ? <RiEyeOffLine size={18} /> : <RiEyeLine size={18} />}
              </button>
            </div>

            <div className="tg-footer-actions" style={{ marginTop: '20px' }}>
              <button type="button" className="odim-btn-cancel" onClick={onClose}>
                Bekor qilish
              </button>
              <button
                type="button"
                className="odim-btn-confirm"
                onClick={handleValidateBot}
                disabled={loading || !botToken.trim()}
              >
                {loading ? <RiLoader4Line className="integ-spin" size={17} /> : <RiArrowRightLine size={17} />}
                <span>{loading ? 'Tekshirilmoqda...' : 'Keyingi: Rejimni tanlash'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: MODE SELECTION & CHANNEL */}
        {step === 2 && (
          <div className="tg-step-content">
            <div className="tg-verified-bot-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px', padding: '10px 14px', marginBottom: '16px' }}>
              <RiCheckLine size={20} color="#10B981" />
              <span style={{ fontSize: '13px', color: '#065f46' }}>
                Bot tasdiqlandi: <strong>{validatedBot?.firstName}</strong> (@{validatedBot?.username})
              </span>
            </div>

            <h4 style={{ margin: '0 0 10px', fontSize: '14px', color: '#1e293b' }}>Ulanish rejimini tanlang:</h4>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
              <div
                onClick={() => {
                  setConnectionMode('bot');
                  setError(null);
                }}
                style={{
                  border: connectionMode === 'bot' ? '2px solid #0088cc' : '1px solid #e2e8f0',
                  background: connectionMode === 'bot' ? '#f0f9ff' : '#ffffff',
                  borderRadius: '12px',
                  padding: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <RiChat1Line size={20} color={connectionMode === 'bot' ? '#0088cc' : '#64748b'} />
                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>Shaxsiy Bot (DM)</strong>
                </div>
                <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: '1.4' }}>
                  Mijozlar to'g'ridan-to'g'ri botga yozganda yozishmalar CRM Inboxga tushadi. Kanal shart emas!
                </p>
                <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#0088cc', fontWeight: 600 }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                  Tavsiya etiladi (Eng tez)
                </div>
              </div>

              <div
                onClick={() => {
                  setConnectionMode('channel');
                  setError(null);
                }}
                style={{
                  border: connectionMode === 'channel' ? '2px solid #0088cc' : '1px solid #e2e8f0',
                  background: connectionMode === 'channel' ? '#f0f9ff' : '#ffffff',
                  borderRadius: '12px',
                  padding: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <RiBroadcastLine size={20} color={connectionMode === 'channel' ? '#0088cc' : '#64748b'} />
                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>Kanal / Guruh</strong>
                </div>
                <p style={{ margin: 0, fontSize: '12px', color: '#64748b', lineHeight: '1.4' }}>
                  Kanal yoki guruhdagi izohlar va yangi postlarni monitoring qilish uchun bot admin qilinadi.
                </p>
              </div>
            </div>

            {connectionMode === 'channel' ? (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px', marginBottom: '16px' }}>
                <div style={{ fontSize: '12px', color: '#475569', lineHeight: '1.45', marginBottom: '10px' }}>
                  1. Kanalingizga kiring ➔ <b>Sozlamalar ➔ Administratorlar</b>.<br />
                  2. <b>@{validatedBot?.username}</b> botini admin qilib qo'shing va <b>"Post Messages"</b> ruxsatini bering.
                </div>
                <label className="tg-field-label" style={{ fontWeight: 600, fontSize: '12px', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Kanal @username yoki havolasi:
                </label>
                <input
                  type="text"
                  placeholder="@odim_yangiliklar yoki https://t.me/odim_yangiliklar"
                  value={channelInput}
                  onChange={e => {
                    setChannelInput(e.target.value);
                    setError(null);
                  }}
                  className="tg-modal-input"
                />
              </div>
            ) : (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px 14px', marginBottom: '16px', fontSize: '12px', color: '#166534' }}>
                ✅ Mijozlar <strong>t.me/{validatedBot?.username}</strong> havolasiga o'tib start bosganlarida, barcha savol va xabarlar avtomatik Yagona Inboxga tushadi.
              </div>
            )}

            <div className="tg-footer-actions">
              <button type="button" className="odim-btn-cancel" onClick={() => setStep(1)} disabled={loading}>
                Ortga
              </button>
              <button
                type="button"
                className="odim-btn-confirm"
                onClick={connectionMode === 'channel' ? handleVerifyChannel : () => setStep(3)}
                disabled={loading || (connectionMode === 'channel' && !channelInput.trim())}
              >
                {loading ? <RiLoader4Line className="integ-spin" size={17} /> : <RiArrowRightLine size={17} />}
                <span>{loading ? 'Tekshirilmoqda...' : 'Keyingi: Sozlamalar'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: SETTINGS & CONFIRMATION */}
        {step === 3 && (
          <div className="tg-step-content">
            <div className="tg-success-summary-box" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#0088cc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <RiTelegramFill size={20} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '14px', color: '#0f172a' }}>{validatedBot?.firstName} (@{validatedBot?.username})</h4>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    Rejim: {connectionMode === 'bot' ? 'Shaxsiy Bot (DM chat)' : (verifiedChannel?.title || channelInput)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                <span style={{ background: '#ecfdf5', color: '#065f46', fontSize: '11px', fontWeight: 600, padding: '3px 8px', borderRadius: '6px' }}>
                  ✅ Bot Faol
                </span>
                <span style={{ background: '#ecfdf5', color: '#065f46', fontSize: '11px', fontWeight: 600, padding: '3px 8px', borderRadius: '6px' }}>
                  ✅ Webhook Tayyor
                </span>
                <span style={{ background: '#f1f5f9', color: '#475569', fontSize: '11px', fontWeight: 600, padding: '3px 8px', borderRadius: '6px' }}>
                  🔒 AES-256 Shifrlangan
                </span>
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '6px' }}>
                Yangi lidlar tushadigan Savdo (Kanban) ustuni:
              </label>
              <select
                value={targetColumn}
                onChange={e => setTargetColumn(e.target.value)}
                style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '13px', background: '#ffffff', color: '#0f172a' }}
              >
                <option value="col-1">#1-bosqich: Yangi lid / Murojaat keldi</option>
                <option value="col-2">#2-bosqich: Aloqa o'rnatildi / Suhbat</option>
                <option value="col-3">#3-bosqich: Qaror qabul qilish</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoLead}
                  onChange={e => setAutoLead(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#0088cc' }}
                />
                <span>Yangi murojaatlardan avtomatik Kanban kartochkasi yaratish</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={syncMessages}
                  onChange={e => setSyncMessages(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#0088cc' }}
                />
                <span>Xabarlarni real-vaqtda 'Yagona Inbox' bilan sinxronlash</span>
              </label>
            </div>

            <div className="tg-footer-actions">
              <button type="button" className="odim-btn-cancel" onClick={() => setStep(2)} disabled={loading}>
                Ortga
              </button>
              <button
                type="button"
                className="odim-btn-confirm"
                onClick={handleFinishConnection}
                disabled={loading}
              >
                {loading ? <RiLoader4Line className="integ-spin" size={17} /> : <RiCheckDoubleLine size={17} />}
                <span>{loading ? 'Saqlanmoqda...' : 'Tayyor! Ulanishni Yakunlash'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
