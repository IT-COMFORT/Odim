import { useState } from 'react';
import {
  RiCloseLine,
  RiCheckLine,
  RiExternalLinkLine,
  RiTelegramFill,
  RiWhatsappFill,
  RiFacebookCircleFill,
  RiInstagramFill,
  RiInformationLine
} from 'react-icons/ri';
import './IntegrationsModals.css';

interface Props {
  initialChannel?: 'telegram' | 'whatsapp' | 'facebook' | 'instagram' | string;
  onClose: () => void;
  onOpenConnect?: (channel: string) => void;
}

export default function SetupGuideModal({ initialChannel = 'telegram', onClose, onOpenConnect }: Props) {
  const [selectedChannel, setSelectedChannel] = useState<'telegram' | 'whatsapp' | 'facebook' | 'instagram'>(
    (initialChannel as any) || 'telegram'
  );

  return (
    <div className="odim-modal-backdrop" onClick={onClose}>
      <div className="odim-guide-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '680px', width: '92%' }}>
        {/* Header */}
        <div className="guide-modal-header" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '14px', marginBottom: '14px' }}>
          <div className="guide-title-box">
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
              Integratsiyalarni Sozlash Qo'llanmasi
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Har bir kanalni Odim CRM bilan rasmiy va to'g'ri bog'lash yo'riqnomasi
            </p>
          </div>
          <button className="modal-close-x" onClick={onClose} title="Yopish">
            <RiCloseLine size={20} />
          </button>
        </div>

        {/* Channel Switcher Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', background: '#f8fafc', padding: '6px', borderRadius: '12px', marginBottom: '16px', border: '1px solid #e2e8f0' }}>
          <button
            type="button"
            onClick={() => setSelectedChannel('telegram')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '10px 6px',
              border: 'none',
              borderRadius: '8px',
              background: selectedChannel === 'telegram' ? '#ffffff' : 'transparent',
              color: selectedChannel === 'telegram' ? '#0088cc' : '#64748b',
              fontWeight: selectedChannel === 'telegram' ? 700 : 500,
              fontSize: '12px',
              boxShadow: selectedChannel === 'telegram' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              cursor: 'pointer'
            }}
          >
            <RiTelegramFill size={16} />
            <span>Telegram</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedChannel('whatsapp')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '10px 6px',
              border: 'none',
              borderRadius: '8px',
              background: selectedChannel === 'whatsapp' ? '#ffffff' : 'transparent',
              color: selectedChannel === 'whatsapp' ? '#25D366' : '#64748b',
              fontWeight: selectedChannel === 'whatsapp' ? 700 : 500,
              fontSize: '12px',
              boxShadow: selectedChannel === 'whatsapp' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              cursor: 'pointer'
            }}
          >
            <RiWhatsappFill size={16} />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedChannel('instagram')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '10px 6px',
              border: 'none',
              borderRadius: '8px',
              background: selectedChannel === 'instagram' ? '#ffffff' : 'transparent',
              color: selectedChannel === 'instagram' ? '#dc2743' : '#64748b',
              fontWeight: selectedChannel === 'instagram' ? 700 : 500,
              fontSize: '12px',
              boxShadow: selectedChannel === 'instagram' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              cursor: 'pointer'
            }}
          >
            <RiInstagramFill size={16} />
            <span>Instagram</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedChannel('facebook')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '10px 6px',
              border: 'none',
              borderRadius: '8px',
              background: selectedChannel === 'facebook' ? '#ffffff' : 'transparent',
              color: selectedChannel === 'facebook' ? '#1877f2' : '#64748b',
              fontWeight: selectedChannel === 'facebook' ? 700 : 500,
              fontSize: '12px',
              boxShadow: selectedChannel === 'facebook' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
              cursor: 'pointer'
            }}
          >
            <RiFacebookCircleFill size={16} />
            <span>Facebook</span>
          </button>
        </div>

        {/* Guide Content Body */}
        <div className="guide-modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {/* 1. TELEGRAM GUIDE */}
          {selectedChannel === 'telegram' && (
            <div className="guide-step-cards">
              <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', display: 'flex', gap: '10px' }}>
                <RiInformationLine size={20} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '13px', color: '#0369a1', lineHeight: '1.45' }}>
                  Telegram boti orqali mijozlar bilan to'g'ridan-to'g'ri suhbatlashish uchun rasmiy <b>@BotFather</b> orqali bot tokenini olishingiz kifoya.
                </div>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#0088cc' }}>1-Qadam</span>
                <strong>@BotFather da Bot yaratish</strong>
                <p>Telegramda rasmiy <b>@BotFather</b> ga o'ting va <code>/newbot</code> buyrug'ini yuboring. Botingizga nom va oxiri <code>bot</code> bilan tugaydigan username bering (masalan: <i>brend_crm_bot</i>).</p>
                <a
                  href="https://t.me/BotFather"
                  target="_blank"
                  rel="noreferrer"
                  className="guide-link-btn"
                  style={{ background: '#0088cc', color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, marginTop: '8px' }}
                >
                  <RiTelegramFill size={16} />
                  <span>@BotFather ni Telegramda ochish</span>
                  <RiExternalLinkLine size={14} />
                </a>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#0088cc' }}>2-Qadam</span>
                <strong>Bot Tokenini nusxalash</strong>
                <p>BotFather bergan HTTP API tokenni (masalan: <code>8862096129:AAElvj7...</code>) nusxalang va Odim CRM dagi <b>"Telegramni Ulash"</b> oynasiga kiriting.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#0088cc' }}>3-Qadam</span>
                <strong>Ulanish rejimini tanlash</strong>
                <p>
                  * <b>Shaxsiy Bot (DM) rejimi</b>: Mijozlar botingizga yozganda xabarlar to'g'ridan-to'g'ri CRM Yagona Inboxga tushadi (kanal shart emas).<br />
                  * <b>Kanal monitoringi</b>: Agar kanaldagi izohlarni kuzatmoqchi bo'lsangiz, botingizni kanalga Administrator qilib qo'shing.
                </p>
              </div>
            </div>
          )}

          {/* 2. WHATSAPP GUIDE */}
          {selectedChannel === 'whatsapp' && (
            <div className="guide-step-cards">
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', display: 'flex', gap: '10px' }}>
                <RiInformationLine size={20} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '13px', color: '#166534', lineHeight: '1.45' }}>
                  WhatsApp rasmiy <b>Meta Cloud API v21.0</b> orqali 24/7 uzluksiz ishlaydi. Telefon o'chib qolsa ham xabarlar to'xtamaydi.
                </div>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#25D366' }}>1-Qadam</span>
                <strong>Meta Developer portaliga kirish</strong>
                <p><b>developers.facebook.com</b> ga kiring, tizimga kiring va "My Apps ➔ Create App ➔ Other ➔ Business" turidagi ilova oching.</p>
                <a
                  href="https://developers.facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  className="guide-link-btn"
                  style={{ background: '#25D366', color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, marginTop: '8px' }}
                >
                  <RiWhatsappFill size={16} />
                  <span>Meta Developers Portalini Ochish</span>
                  <RiExternalLinkLine size={14} />
                </a>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#25D366' }}>2-Qadam</span>
                <strong>Phone Number ID va WABA ID ni olish</strong>
                <p>Ilovangiz ichida <b>WhatsApp ➔ API Setup</b> bo'limiga kiring. U yerdan <b>Phone Number ID</b> va <b>WhatsApp Business Account ID</b> qiymatlarini nusxalang.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#25D366' }}>3-Qadam</span>
                <strong>Webhook sozlash</strong>
                <p><b>WhatsApp ➔ Configuration ➔ Webhook</b> bo'limiga Odim CRM tomonidan berilgan <b>Callback URL</b> va <b>Verify Token</b> ni kiriting va <code>messages</code> obunasini yoqing.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#25D366' }}>4-Qadam</span>
                <strong>System User doimiy tokeni</strong>
                <p>Business Manager sozlamalarida System User yarating va unga <code>whatsapp_business_messaging</code> ruxsatini berib, tokenini Odim CRM ga kiriting.</p>
              </div>
            </div>
          )}

          {/* 3. INSTAGRAM GUIDE */}
          {selectedChannel === 'instagram' && (
            <div className="guide-step-cards">
              <div style={{ background: '#fdf2f8', border: '1px solid #fbcfe8', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', display: 'flex', gap: '10px' }}>
                <RiInformationLine size={20} color="#db2777" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '13px', color: '#9d174d', lineHeight: '1.45' }}>
                  Instagram Direct xabarlari va izohlarini Odim CRM ga tushishi uchun quyidagi 3 ta oddiy qadamni bajaring:
                </div>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#dc2743' }}>1-Qadam</span>
                <strong>Professional (Biznes) Hisobga O'tish</strong>
                <p>Instagram mobil ilovasida: <i>Sozlamalar ➔ Hisob turi va asboblari ➔ Professional hisobga o'tish (Switch to Professional Account)</i> ni tanlang.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#dc2743' }}>2-Qadam</span>
                <strong>Facebook Sahifasiga Bog'lash</strong>
                <p>Instagram profilida: <i>Profilni tahrirlash (Edit Profile) ➔ Sahifa (Page)</i> bo'limidan o'zingizning Facebook Biznes sahifangizni tanlang va tasdiqlang.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#dc2743' }}>3-Qadam</span>
                <strong>Xabarlarga Ruxsat Berish</strong>
                <p>Instagram ilovasida: <i>Sozlamalar ➔ Xabarlar va hikoyalarga javoblar ➔ Bog'langan vositalar ➔ Xabarlarga kirish (Allow access to messages)</i> tugmachasini <strong>ON (Yoqilgan)</strong> qiling.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#dc2743' }}>4-Qadam</span>
                <strong>Odim CRM da "Instagramni Ulash" ni bosing</strong>
                <p>Meta OAuth orqali Facebook hisobingizga kiring va bog'langan Instagram profilini tanlang. Qolganini Odim avtomatik sozlaydi.</p>
              </div>
            </div>
          )}

          {/* 4. FACEBOOK GUIDE */}
          {selectedChannel === 'facebook' && (
            <div className="guide-step-cards">
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', display: 'flex', gap: '10px' }}>
                <RiInformationLine size={20} color="#1d4ed8" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '13px', color: '#1e40af', lineHeight: '1.45' }}>
                  Facebook Messenger xabarlari va Facebook Lead Ads arizalarini to'g'ridan-to'g'ri CRM ga qabul qilish yo'riqnomasi.
                </div>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#1877f2' }}>1-Qadam</span>
                <strong>Facebook Biznes Sahifasi</strong>
                <p>Facebook hisobingizda biznes sahifangiz borligiga va siz unda Administrator ekanligingizga ishonch hosil qiling.</p>
                <a
                  href="https://www.facebook.com/pages/create"
                  target="_blank"
                  rel="noreferrer"
                  className="guide-link-btn"
                  style={{ background: '#1877f2', color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, marginTop: '8px' }}
                >
                  <RiFacebookCircleFill size={16} />
                  <span>Facebookda Sahifa Ochish</span>
                  <RiExternalLinkLine size={14} />
                </a>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#1877f2' }}>2-Qadam</span>
                <strong>"Facebookni Ulash" tugmasini bosing</strong>
                <p>Odim CRM da "Facebookni Ulash" tugmasini bosing va ochilgan Meta popup oynasida sahifangizni belgilang.</p>
              </div>

              <div className="guide-card">
                <span className="guide-badge" style={{ background: '#1877f2' }}>3-Qadam</span>
                <strong>Messenger va Lead Ads ruxsatlari</strong>
                <p>Meta so'ragan barcha ruxsatnomalarga (xabarlarni boshqarish, arizalarni qabul qilish) rozilik bering. Tizim webhookni avtomatik ulaydi.</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="guide-modal-footer" style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px', marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" className="odim-btn odim-btn-secondary" onClick={onClose}>
            Yopish
          </button>
          {onOpenConnect && (
            <button
              type="button"
              className="odim-btn odim-btn-primary"
              onClick={() => {
                onClose();
                onOpenConnect(selectedChannel);
              }}
            >
              <RiCheckLine size={18} />
              <span>{selectedChannel.toUpperCase()}ni Hozir Ulash</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
