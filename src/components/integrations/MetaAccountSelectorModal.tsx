import { useState, useEffect } from 'react';
import { api } from '../../api';
import {
  RiFacebookCircleFill,
  RiInstagramFill,
  RiCheckDoubleLine,
  RiAlertLine,
  RiLoader4Line,
  RiCloseLine,
  RiShieldCheckLine,
  RiInformationLine
} from 'react-icons/ri';
import './IntegrationsModals.css';

export interface DiscoveredPage {
  pageId: string;
  pageName: string;
  category: string;
  pagePicture?: string;
  hasInstagram: boolean;
  instagram?: {
    id: string;
    username: string;
    name: string;
    profilePicture?: string;
  } | null;
}

interface Props {
  sessionId: string;
  targetPlatform?: 'facebook' | 'instagram' | 'all';
  onSuccess: (connectedPage: string, connectedIg?: string) => void;
  onClose: () => void;
}

export default function MetaAccountSelectorModal({
  sessionId,
  targetPlatform = 'all',
  onSuccess,
  onClose
}: Props) {
  const isFbOnly = targetPlatform === 'facebook';
  const isIgOnly = targetPlatform === 'instagram';

  const [pages, setPages] = useState<DiscoveredPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedPageId, setSelectedPageId] = useState<string>('');
  
  // Strictly isolate default connection states based on the initiated platform
  const [connectFacebook, setConnectFacebook] = useState<boolean>(!isIgOnly);
  const [connectInstagram, setConnectInstagram] = useState<boolean>(!isFbOnly);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadDiscovered() {
      try {
        setLoading(true);
        setError(null);
        const res = await api.getMetaDiscoveredAccounts(sessionId);
        if (res.success && res.pages) {
          setPages(res.pages);
          if (res.pages.length > 0) {
            // For Instagram-only flow, prefer selecting a page that has an Instagram account linked
            if (isIgOnly) {
              const pageWithIg = res.pages.find((p: DiscoveredPage) => p.hasInstagram && p.instagram?.id);
              setSelectedPageId(pageWithIg ? pageWithIg.pageId : res.pages[0].pageId);
            } else {
              setSelectedPageId(res.pages[0].pageId);
            }
          }
        } else {
          setError(res.error || 'Meta sahifalarini yuklab bo\'lmadi');
        }
      } catch {
        setError('Server bilan bog\'lanishda xato');
      } finally {
        setLoading(false);
      }
    }
    loadDiscovered();
  }, [sessionId, isIgOnly]);

  const handleConfirm = async () => {
    if (!selectedPageId) {
      setError('Iltimos, kerakli Facebook sahifasini tanlang');
      return;
    }

    const selectedPage = pages.find(p => p.pageId === selectedPageId);
    const selectedIgId = selectedPage?.instagram?.id;

    if (isFbOnly && !connectFacebook) {
      setError('Iltimos, Facebook sahifani ulash belgisini yoqing');
      return;
    }

    if (isIgOnly) {
      if (!selectedIgId) {
        setError('Tanlangan Facebook sahifasiga Instagram biznes hisobi bog\'lanmagan. Iltimos, Instagram bog\'langan sahifani tanlang.');
        return;
      }
      if (!connectInstagram) {
        setError('Iltimos, Instagram hisobini ulash belgisini yoqing');
        return;
      }
    }

    if (!connectFacebook && !connectInstagram) {
      setError('Iltimos, kamida bitta platformani tanlang');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      
      // Send strictly isolated payload
      const res = await api.selectMetaAccount({
        sessionId,
        selectedPageId,
        connectFacebook: isIgOnly ? false : connectFacebook,
        connectInstagram: isFbOnly ? false : (connectInstagram && !!selectedIgId),
        selectedInstagramId: isFbOnly ? undefined : selectedIgId
      });

      if (res.success) {
        onSuccess(res.connectedPage || selectedPage?.pageName || '', res.connectedInstagram);
      } else {
        setError(res.error || res.message || 'Ulanishni tasdiqlashda xatolik yuz berdi');
      }
    } catch {
      setError('Server bilan aloqa xatosi');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="odim-modal-backdrop" onClick={onClose}>
      <div className="odim-selector-modal" onClick={e => e.stopPropagation()}>
        <div className="selector-modal-header">
          <div className="selector-brand-badges">
            {isFbOnly ? (
              <span className="badge-fb"><RiFacebookCircleFill size={22} /> Faqat Facebook Sahifa</span>
            ) : isIgOnly ? (
              <span className="badge-ig"><RiInstagramFill size={22} /> Faqat Instagram Direct</span>
            ) : (
              <>
                <span className="badge-fb"><RiFacebookCircleFill size={22} /> Facebook</span>
                <span className="badge-sep">+</span>
                <span className="badge-ig"><RiInstagramFill size={22} /> Instagram</span>
              </>
            )}
          </div>
          <button className="modal-close-x" onClick={onClose}><RiCloseLine size={20} /></button>
        </div>

        <div className="selector-modal-title">
          <h3>
            {isFbOnly
              ? "Facebook Biznes Sahifasini Tanlang"
              : isIgOnly
              ? "Instagram Biznes Profilini Tanlang"
              : "Meta Sahifasi va Instagram Akkauntini Tanlang"}
          </h3>
          <p>
            {isFbOnly
              ? "Odim CRM tizimiga faqat Facebook Messenger va sahifani ulash uchun sahifani belgilang"
              : isIgOnly
              ? "Odim CRM tizimiga faqat Instagram Direct va izohlarni ulash uchun bog'langan profilni tanlang"
              : "Profilingizga tegishli sahifalardan qaysi birini Odim CRM tizimiga ulamoqchisiz?"}
          </p>
        </div>

        {error && (
          <div className="selector-modal-error">
            <RiAlertLine size={18} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="selector-modal-loading">
            <RiLoader4Line className="integ-spin" size={32} color="#002BFF" />
            <p>Meta hisobingizdagi biznes sahifalar tahlil qilinmoqda...</p>
          </div>
        ) : (
          <div className="selector-pages-list">
            {pages.length === 0 ? (
              <div className="selector-empty-box">
                <RiAlertLine size={32} color="#F59E0B" />
                <p>Ushbu Meta akkauntida hech qanday Facebook sahifasi topilmadi.</p>
                <a
                  href="https://www.facebook.com/pages/create"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-create-page-link"
                >
                  Facebookda yangi sahifa ochish ➔
                </a>
              </div>
            ) : (
              pages.map(page => {
                const isSelected = selectedPageId === page.pageId;
                const hasIg = Boolean(page.instagram && page.instagram.id);

                return (
                  <label
                    key={page.pageId}
                    className={`page-select-card ${isSelected ? 'is-selected' : ''} ${isIgOnly && !hasIg ? 'has-no-ig' : ''}`}
                  >
                    <input
                      type="radio"
                      name="metaPageSelection"
                      checked={isSelected}
                      onChange={() => setSelectedPageId(page.pageId)}
                    />
                    <div className="page-card-avatar">
                      {page.pagePicture ? (
                        <img src={page.pagePicture} alt={page.pageName} />
                      ) : (
                        <RiFacebookCircleFill size={36} color="#1877F2" />
                      )}
                    </div>
                    <div className="page-card-meta">
                      <div className="page-card-name-row">
                        <h4>{page.pageName}</h4>
                        <span className="page-cat-tag">{page.category}</span>
                      </div>

                      {hasIg ? (
                        <div className="linked-ig-pill">
                          <RiInstagramFill size={15} color="#E1306C" />
                          <span>Instagram: <strong>@{page.instagram?.username}</strong></span>
                        </div>
                      ) : (
                        <div className="unlinked-ig-pill">
                          <span>{isIgOnly ? '⚠️ Instagram hisob bog\'lanmagan' : 'Faqat Facebook Sahifa'}</span>
                        </div>
                      )}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        )}

        {/* Feature Switches & Separation Notice */}
        {isFbOnly ? (
          <div className="selector-toggles-box">
            <label className="selector-toggle-item">
              <input
                type="checkbox"
                checked={connectFacebook}
                onChange={e => setConnectFacebook(e.target.checked)}
              />
              <div>
                <strong>Facebook Messenger & Postlarni qabul qilish</strong>
                <small>Mijozlarning Facebook Messenger yozishmalari to'g'ridan-to'g'ri Inboxga tushadi</small>
              </div>
            </label>
            <div className="platform-separation-notice">
              <RiInformationLine size={16} />
              <span>
                <strong>Instagram avtomatik qo'shilmaydi:</strong> Ushbu amal bilan faqat Facebook sahifasi ulanadi. Instagram hisobingizni xohlasangiz Instagram kartochkasidan alohida ulashingiz mumkin.
              </span>
            </div>
          </div>
        ) : isIgOnly ? (
          <div className="selector-toggles-box">
            <label className="selector-toggle-item">
              <input
                type="checkbox"
                checked={connectInstagram}
                onChange={e => setConnectInstagram(e.target.checked)}
              />
              <div>
                <strong>Instagram Direct & Izohlarni yoqish</strong>
                <small>Instagram DM va post ostidagi sharhlar avtomatik Inboxga keladi</small>
              </div>
            </label>
            <div className="platform-separation-notice">
              <RiInformationLine size={16} />
              <span>
                <strong>Facebook avtomatik qo'shilmaydi:</strong> Ushbu amal bilan faqat Instagram hisobi ulanadi. Facebook sahifangizni xohlasangiz Facebook kartochkasidan alohida ulashingiz mumkin.
              </span>
            </div>
          </div>
        ) : (
          <div className="selector-toggles-box">
            <label className="selector-toggle-item">
              <input
                type="checkbox"
                checked={connectFacebook}
                onChange={e => setConnectFacebook(e.target.checked)}
              />
              <div>
                <strong>Facebook Messenger & Postlarni qabul qilish</strong>
                <small>Mijozlarning Facebook Messenger yozishmalari to'g'ridan-to'g'ri Inboxga tushadi</small>
              </div>
            </label>

            <label className="selector-toggle-item">
              <input
                type="checkbox"
                checked={connectInstagram}
                onChange={e => setConnectInstagram(e.target.checked)}
              />
              <div>
                <strong>Instagram Direct & Izohlarni yoqish</strong>
                <small>Instagram DM va post ostidagi barcha sharhlar avto-lidga aylanadi</small>
              </div>
            </label>
          </div>
        )}

        <div className="selector-security-note">
          <RiShieldCheckLine size={16} color="#10B981" />
          <span>Barcha ruxsat kalitlari AES-256-GCM standarti bo'yicha shifrlanadi.</span>
        </div>

        <div className="selector-modal-actions">
          <button type="button" className="odim-btn-cancel" onClick={onClose} disabled={submitting}>
            Bekor qilish
          </button>
          <button
            type="button"
            className="odim-btn-confirm"
            onClick={handleConfirm}
            disabled={submitting || loading || pages.length === 0}
          >
            {submitting ? (
              <>
                <RiLoader4Line className="integ-spin" size={17} />
                <span>Ulanmoqda...</span>
              </>
            ) : (
              <>
                <RiCheckDoubleLine size={17} />
                <span>
                  {isFbOnly
                    ? "Faqat Facebookni Ulash"
                    : isIgOnly
                    ? "Faqat Instagramni Ulash"
                    : "Ulashni Tasdiqlash"}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
