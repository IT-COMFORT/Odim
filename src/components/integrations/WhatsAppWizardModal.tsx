import { useState } from 'react';
import { api } from '../../api';
import {
  RiWhatsappFill,
  RiCheckDoubleLine,
  RiAlertLine,
  RiLoader4Line,
  RiCloseLine,
  RiEyeLine,
  RiEyeOffLine,
  RiCloudLine,
  RiQrCodeLine,
  RiFileCopyLine,
  RiCheckLine,
  RiAddLine,
  RiDeleteBinLine,
  RiInformationLine,
  RiArrowRightLine
} from 'react-icons/ri';
import './IntegrationsModals.css';

interface Props {
  initialConfig?: any;
  onSuccess: (phone: string, method: string) => void;
  onClose: () => void;
}

export default function WhatsAppWizardModal({ initialConfig, onSuccess, onClose }: Props) {
  // Cloud API as the primary official method
  const [activeTab, setActiveTab] = useState<'cloud_api' | 'qr'>('cloud_api');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tab 1: Cloud API State (Official Meta WABA)
  const [phoneNumberId, setPhoneNumberId] = useState(initialConfig?.phone_number_id || '');
  const [wabaId, setWabaId] = useState(initialConfig?.waba_id || '');
  const [accessToken, setAccessToken] = useState(initialConfig?.access_token || '');
  const [showAccessToken, setShowAccessToken] = useState(false);
  const [cloudPhone, setCloudPhone] = useState(initialConfig?.phone_number || '+998 90 123 45 67');
  const [businessName, setBusinessName] = useState(initialConfig?.business_name || 'Odim Business');
  const [cloudAutoLead, setCloudAutoLead] = useState(true);
  const [cloudSyncInbox, setCloudSyncInbox] = useState(true);

  // Tab 2: WhatsApp Web (Bridge) State
  const [qrPhone, setQrPhone] = useState(initialConfig?.phone_number || '+998 90 123 45 67');
  const [deviceName, setDeviceName] = useState(initialConfig?.device_name || 'WhatsApp Web (Chrome)');

  // Quick Replies
  const [quickReplies, setQuickReplies] = useState<string[]>(
    initialConfig?.quick_replies || [
      "Assalomu alaykum! Narxlar va mahsulotlar bo'yicha ma'lumot beramiz.",
      "Buyurtmangiz qabul qilindi, mutaxassisimiz tez orada bog'lanadi.",
      "Xizmatingizdamiz! Qanday yordam bera olamiz?"
    ]
  );
  const [newQuickReply, setNewQuickReply] = useState('');

  const copyToClipboard = (text: string, keyName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleAddQuickReply = () => {
    if (!newQuickReply.trim()) return;
    setQuickReplies(prev => [...prev, newQuickReply.trim()]);
    setNewQuickReply('');
  };

  const handleRemoveQuickReply = (index: number) => {
    setQuickReplies(prev => prev.filter((_, i) => i !== index));
  };

  // Submit Cloud API Connection (Official)
  const handleConnectCloud = async () => {
    if (!phoneNumberId.trim() || !wabaId.trim() || !accessToken.trim()) {
      setError("Iltimos, Phone Number ID, WABA ID va Access Token maydonlarini to'liq kiriting");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.connectWhatsApp({
        connection_type: 'cloud_api',
        phone_number_id: phoneNumberId.trim(),
        waba_id: wabaId.trim(),
        access_token: accessToken.trim(),
        phone_number: cloudPhone.trim(),
        business_name: businessName.trim(),
        quick_replies: quickReplies,
        auto_lead: cloudAutoLead,
        sync_messages: cloudSyncInbox
      });

      if (res.success) {
        onSuccess(res.config?.phone_number || cloudPhone.trim(), 'Meta Cloud API');
      } else {
        setError(res.message || 'WhatsApp Cloud API ulanishda xatolik yuz berdi');
      }
    } catch {
      setError('Server bilan aloqa xatosi. Qaytadan urinib ko\'ring.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Sandbox / Test Web Connection
  const handleConnectSandbox = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.connectWhatsApp({
        connection_type: 'qr',
        phone_number: qrPhone.trim() || '+998 90 123 45 67',
        device_name: deviceName,
        auto_lead: true,
        sync_messages: true
      });

      if (res.success) {
        onSuccess(qrPhone.trim() || '+998 90 123 45 67', 'Sinov Rejimi');
      } else {
        setError(res.message || 'Sinov rejimini yoqishda xatolik yuz berdi');
      }
    } catch {
      setError('Server bilan aloqa xatosi');
    } finally {
      setLoading(false);
    }
  };

  const webhookUrl = initialConfig?.webhook_url || 'https://coupled-musical-taste-zoloft.trycloudflare.com/api/whatsapp/webhook';
  const verifyToken = initialConfig?.verify_token || 'odim_wa_secret_token_2026';

  return (
    <div className="odim-modal-backdrop" onClick={onClose}>
      <div className="odim-whatsapp-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '680px', width: '92%' }}>
        {/* Header */}
        <div className="tg-modal-header" style={{ borderBottom: '1px solid #e2e8f0', padding: '18px 24px' }}>
          <div className="tg-brand-badge" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
              <RiWhatsappFill size={26} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>WhatsApp Ulagichi</h3>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                Meta Cloud API (Rasmiy WABA) yoki Sinov rejimi orqali ulash
              </p>
            </div>
          </div>
          <button className="modal-close-x" onClick={onClose} title="Yopish">
            <RiCloseLine size={20} />
          </button>
        </div>

        {/* Tab Navigation (Clean without duplicate emoji) */}
        <div style={{ display: 'flex', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '0 24px' }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('cloud_api');
              setError(null);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '14px 18px',
              border: 'none',
              background: 'transparent',
              fontSize: '13px',
              fontWeight: activeTab === 'cloud_api' ? 700 : 500,
              color: activeTab === 'cloud_api' ? '#25D366' : '#64748b',
              borderBottom: activeTab === 'cloud_api' ? '2.5px solid #25D366' : '2.5px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <RiCloudLine size={18} />
            <span>Meta Cloud API (Rasmiy WABA)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('qr');
              setError(null);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '14px 18px',
              border: 'none',
              background: 'transparent',
              fontSize: '13px',
              fontWeight: activeTab === 'qr' ? 700 : 500,
              color: activeTab === 'qr' ? '#25D366' : '#64748b',
              borderBottom: activeTab === 'qr' ? '2.5px solid #25D366' : '2.5px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <RiQrCodeLine size={18} />
            <span>WhatsApp Web (Telefon QR)</span>
          </button>
        </div>

        {error && (
          <div className="selector-modal-error" style={{ margin: '14px 24px 0' }}>
            <RiAlertLine size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Modal Content Body */}
        <div style={{ maxHeight: 'calc(80vh - 170px)', overflowY: 'auto', padding: '20px 24px' }}>
          {/* TAB 1: OFFICIAL META CLOUD API */}
          {activeTab === 'cloud_api' && (
            <div>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px 14px', marginBottom: '16px', display: 'flex', gap: '10px' }}>
                <RiInformationLine size={20} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '12.5px', color: '#166534', lineHeight: '1.45' }}>
                  <strong>Meta Cloud API — eng ishonchli va 24/7 uzluksiz usul.</strong><br />
                  Telefoningiz o'chib qolsa ham xabarlar to'xtamaydi. Ma'lumotlarni <b>developers.facebook.com ➔ WhatsApp ➔ API Setup</b> bo'limidan oling.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Phone Number ID: <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Masalan: 104928174829102"
                    value={phoneNumberId}
                    onChange={e => {
                      setPhoneNumberId(e.target.value);
                      setError(null);
                    }}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '13px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    WABA ID (Account ID): <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Masalan: 982348571029384"
                    value={wabaId}
                    onChange={e => {
                      setWabaId(e.target.value);
                      setError(null);
                    }}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Permanent System User Access Token: <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showAccessToken ? 'text' : 'password'}
                    placeholder="EAA..."
                    value={accessToken}
                    onChange={e => {
                      setAccessToken(e.target.value);
                      setError(null);
                    }}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 40px 0 12px', fontSize: '13px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessToken(!showAccessToken)}
                    style={{ position: 'absolute', right: '10px', top: '9px', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
                  >
                    {showAccessToken ? <RiEyeOffLine size={18} /> : <RiEyeLine size={18} />}
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Biznes Telefon Raqami (kutilayotgan):
                  </label>
                  <input
                    type="text"
                    value={cloudPhone}
                    onChange={e => setCloudPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '13px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Biznes Nomi:
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={e => setBusinessName(e.target.value)}
                    placeholder="Kompaniya nomi"
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '13px' }}
                  />
                </div>
              </div>

              {/* Webhook Endpoint & Verify Token Copiers */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', marginBottom: '16px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '8px' }}>
                  Meta Developers uchun Webhook parametrlari:
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '6px 10px', fontSize: '12px' }}>
                    <span style={{ color: '#64748b', flexShrink: 0 }}>Callback URL:</span>
                    <code style={{ color: '#0f172a', margin: '0 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {webhookUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(webhookUrl, 'webhook')}
                      style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', fontWeight: 600, flexShrink: 0 }}
                    >
                      {copiedKey === 'webhook' ? <RiCheckLine size={14} color="#10B981" /> : <RiFileCopyLine size={14} />}
                      <span>{copiedKey === 'webhook' ? "Nusxalandi" : "Nusxa"}</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '6px 10px', fontSize: '12px' }}>
                    <span style={{ color: '#64748b', flexShrink: 0 }}>Verify Token:</span>
                    <code style={{ color: '#0f172a', margin: '0 8px' }}>{verifyToken}</code>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(verifyToken, 'verifyToken')}
                      style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', fontWeight: 600, flexShrink: 0 }}
                    >
                      {copiedKey === 'verifyToken' ? <RiCheckLine size={14} color="#10B981" /> : <RiFileCopyLine size={14} />}
                      <span>{copiedKey === 'verifyToken' ? "Nusxalandi" : "Nusxa"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Replies / Templates */}
              <div style={{ marginBottom: '16px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '6px' }}>
                  Quick Replies (Tezkor shablon javoblar):
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                  {quickReplies.map((reply, idx) => (
                    <div
                      key={idx}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', color: '#166534' }}
                    >
                      <span>💬 {reply}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveQuickReply(idx)}
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px 4px' }}
                        title="O'chirish"
                      >
                        <RiDeleteBinLine size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Yangi tezkor javob..."
                    value={newQuickReply}
                    onChange={e => setNewQuickReply(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddQuickReply())}
                    style={{ flex: 1, height: '34px', borderRadius: '6px', border: '1px solid #cbd5e1', padding: '0 10px', fontSize: '12px' }}
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickReply}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0 12px', borderRadius: '6px', background: '#f1f5f9', border: '1px solid #cbd5e1', fontSize: '12px', color: '#334155', cursor: 'pointer', fontWeight: 600 }}
                  >
                    <RiAddLine size={14} />
                    <span>Qo'shish</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="tg-footer-actions" style={{ borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                <button type="button" className="odim-btn-cancel" onClick={onClose} disabled={loading}>
                  Bekor qilish
                </button>
                <button
                  type="button"
                  className="odim-btn-confirm"
                  style={{ background: '#25D366', borderColor: '#25D366' }}
                  onClick={handleConnectCloud}
                  disabled={loading || !phoneNumberId.trim() || !wabaId.trim() || !accessToken.trim()}
                >
                  {loading ? <RiLoader4Line className="integ-spin" size={17} /> : <RiCheckDoubleLine size={17} />}
                  <span>{loading ? 'Meta orqali tekshirilmoqda...' : 'Cloud API ni Saqlash & Ulash'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: WHATSAPP WEB / BRIDGE CLARIFICATION */}
          {activeTab === 'qr' && (
            <div>
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <RiInformationLine size={24} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <h4 style={{ margin: '0 0 6px', fontSize: '14px', color: '#92400e' }}>
                      WhatsApp Web (Telefon QR-kod) usuli haqida:
                    </h4>
                    <p style={{ margin: 0, fontSize: '12.5px', color: '#78350f', lineHeight: '1.55' }}>
                      Telefon orqali (WhatsApp Web) to'g'ridan-to'g'ri skanerlash uchun serveringizda doimiy fon brauzeri (Chromium / Baileys Gateway) xizmati ishga tushirilgan bo'lishi lozim.<br /><br />
                      Telefon batareyasi tugasa yoki internet uzilsa, oddiy WhatsApp Web xabarlarni to'xtatib qo'yadi. Shu sababli Odim CRM da xalqaro standartdagi <b>Meta Cloud API</b> usulidan foydalanish qat'iy tavsiya etiladi.
                    </p>
                  </div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: '13px', color: '#1e293b' }}>
                  Yagona Inboxda sinab ko'rish (Sinov Rejimi):
                </h4>
                <p style={{ margin: '0 0 14px', fontSize: '12px', color: '#64748b' }}>
                  Agar siz hozirda Meta Cloud API ochmagan bo'lsangiz, tizimni sinab ko'rish uchun "Sinov rejimini" faollashtirishingiz va Yagona Inbox orqali WhatsApp xabarlar oqimini tekshirishingiz mumkin.
                </p>

                <div style={{ marginBottom: '12px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Telefon raqami:
                  </label>
                  <input
                    type="text"
                    className="odim-input"
                    value={qrPhone}
                    onChange={e => setQrPhone(e.target.value)}
                    style={{ width: '100%', height: '38px', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0 12px', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '16px' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('cloud_api')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: '#0284c7', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                >
                  <RiCloudLine size={16} />
                  <span>Rasmiy Meta Cloud API ga o'tish</span>
                </button>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="odim-btn-cancel" onClick={onClose} disabled={loading}>
                    Bekor qilish
                  </button>
                  <button
                    type="button"
                    className="odim-btn-confirm"
                    style={{ background: '#0284c7', borderColor: '#0284c7' }}
                    onClick={handleConnectSandbox}
                    disabled={loading}
                  >
                    {loading ? <RiLoader4Line className="integ-spin" size={17} /> : <RiArrowRightLine size={17} />}
                    <span>Sinov Rejimida Faollashtirish</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
