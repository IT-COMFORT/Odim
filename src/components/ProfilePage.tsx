import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import {
  AVATAR_BG_COLORS,
  getInitialsAvatarBg,
  renderInitialsAvatar
} from '../utils/avatars';
import {
  UserRound,
  UserRoundCog,
  Phone,
  Mail,
  Eye,
  EyeOff,
  Copy,
  Check,
  CircleCheck,
  CircleCheckBig,
  ImagePlus,
  Trash2,
  Palette,
  ShieldCheck,
  Crown,
  BriefcaseBusiness,
  Wrench,
  Wallet,
  BadgeCheck,
  Loader2,
} from 'lucide-react';
import './ProfilePage.css';

const getRoleIcon = (roleId?: string, size = 14) => {
  switch (roleId) {
    case 'super_admin':
      return <Crown size={size} strokeWidth={2} />;
    case 'admin':
      return <ShieldCheck size={size} strokeWidth={2} />;
    case 'manager':
      return <BriefcaseBusiness size={size} strokeWidth={2} />;
    case 'specialist':
      return <Wrench size={size} strokeWidth={2} />;
    case 'cashier':
    case 'kassir':
      return <Wallet size={size} strokeWidth={2} />;
    default:
      return <BadgeCheck size={size} strokeWidth={2} />;
  }
};

const cleanText = (text?: string): string => {
  if (!text) return '';
  return text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1FA70}-\u{1FAFF}\u{2300}-\u{23FF}\u{2B50}\u{200D}\u{FE0F}]/gu, '').trim();
};

export default function ProfilePage() {
  const { currentUser, currentRoleId, currentRole, roles, isDiyor, updateCurrentUserAvatar } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Avatar = uploaded photo, or the user's initials on a chosen color.
  const [selectedBg, setSelectedBg] = useState<string>(AVATAR_BG_COLORS[1].hex);
  const [customImageData, setCustomImageData] = useState<string | null>(null);

  // Page interaction states
  const [isSaving, setIsSaving] = useState(false);
  const [copiedPwd, setCopiedPwd] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load user data on mount / change
  useEffect(() => {
    if (currentUser) {
      const parts = (currentUser.name || '').trim().split(' ');
      setFirstName(currentUser.firstName || parts[0] || '');
      setLastName(currentUser.lastName || parts.slice(1).join(' ') || '');
      setPhone(currentUser.phone || '');
      setEmail(currentUser.email || '');
      setPassword(currentUser.password || '123456');

      const savedBg = getInitialsAvatarBg(currentUser.avatar);
      const isOldIllustration = currentUser.avatar?.startsWith('data:image/svg+xml') && !savedBg;
      if (savedBg) {
        setSelectedBg(savedBg);
        setCustomImageData(null);
      } else if (currentUser.avatar && !isOldIllustration) {
        setCustomImageData(currentUser.avatar);
      } else {
        // No avatar yet, or one of the removed cartoon presets: fall back to initials.
        setCustomImageData(null);
      }
    }
  }, [currentUser]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const initials = firstName
    ? `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase()
    : (currentUser?.name?.slice(0, 2).toUpperCase() || 'U');

  // Active preview image
  const currentPreview = customImageData || renderInitialsAvatar(initials, selectedBg);

  const handleSelectBg = (hex: string) => {
    setSelectedBg(hex);
    setCustomImageData(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (loadEvt) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = Math.min(img.width, img.height);
        const startX = (img.width - size) / 2;
        const startY = (img.height - size) / 2;

        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, startX, startY, size, size, 0, 0, 256, 256);
          const compressed = canvas.toDataURL('image/jpeg', 0.88);
          setCustomImageData(compressed);
        }
      };
      img.src = loadEvt.target?.result as string;
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Drops the photo; the initials avatar is saved with "Saqlash".
  const handleRemovePhoto = () => {
    setCustomImageData(null);
  };

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);

    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    const matchedRole = roles.find(r => r.id === currentRoleId);
    const staffId = currentUser?.id || 'st-loc-user';
    const avatarToSave = customImageData ? customImageData : currentPreview;

    try {
      // 1. Update Staff profile on server
      await api.updateStaff(staffId, {
        id: staffId,
        name: fullName,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password: password.trim(),
        role: currentRoleId,
        role_id: currentRoleId,
        roleTitle: matchedRole?.title || matchedRole?.name || (isDiyor ? 'Super Admin' : 'Kassir'),
        avatar: avatarToSave
      });

      // 2. Update Avatar through context (broadcasts & updates all components)
      await updateCurrentUserAvatar(avatarToSave);

      // 3. Update localStorage & context user
      const updatedUser = {
        ...(currentUser || {}),
        id: staffId,
        name: fullName,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password: password.trim(),
        role: currentRoleId,
        avatar: avatarToSave
      };
      localStorage.setItem('odim_user', JSON.stringify(updatedUser));

      showToast("Profil ma'lumotlaringiz va yangi avataringiz saqlandi!");
    } catch {
      showToast("Xatolik: Ma'lumotlarni saqlashda uzilish yuz berdi");
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = `${firstName} ${lastName}`.trim() || currentUser?.name || 'Foydalanuvchi';

  return (
    <div className="profile-page-wrapper">
      {toastMsg && (
        <div className="profile-toast">
          <CircleCheck size={18} strokeWidth={2} color="#38bdf8" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. TOP HERO CARD */}
      <div className="profile-hero-card">
        <div className="profile-hero-left">
          <div className="profile-hero-avatar-wrap">
            {currentPreview ? (
              <img src={currentPreview} alt={displayName} className="profile-hero-avatar-img" />
            ) : (
              initials
            )}
            <span className="profile-hero-online" title="Online" />
          </div>

          <div className="profile-hero-info">
            <h2>{displayName}</h2>
            <div className="profile-hero-meta">
              <span className="profile-role-badge">
                {getRoleIcon(currentRoleId, 13)}
                <span>{cleanText(currentRole?.badge || currentRole?.name || (isDiyor ? 'Super Admin' : 'Kassir'))}</span>
              </span>
              <span className="profile-phone-text">
                {phone || currentUser?.phone || 'Telefon kiritilmagan'}
              </span>
            </div>
          </div>
        </div>

        <div className="profile-hero-actions">
          <button
            type="button"
            className="profile-save-btn-top"
            disabled={isSaving}
            onClick={handleSaveAll}
          >
            {isSaving ? <Loader2 size={17} strokeWidth={2.2} className="profile-spin" /> : <CircleCheckBig size={17} strokeWidth={2.1} />}
            <span>{isSaving ? "Saqlanmoqda..." : "O'zgarishlarni saqlash"}</span>
          </button>
        </div>
      </div>

      {/* 2. TWO-COLUMN MAIN CONTENT */}
      <div className="profile-content-grid">
        {/* LEFT COLUMN: PROFILE PHOTO (initials on a color, or an uploaded photo) */}
        <div className="profile-section-card">
          <div className="profile-card-header">
            <div className="profile-card-header-left">
              <div className="profile-card-icon-wrap">
                <ImagePlus size={19} strokeWidth={1.9} />
              </div>
              <div>
                <h3 className="profile-card-title">Profil rasmi</h3>
                <p className="profile-card-subtitle">Rang tanlang yoki o'z rasmingizni yuklang</p>
              </div>
            </div>
          </div>

          <div className="pav">
            <div className="pav-preview">
              <img src={currentPreview} alt={displayName} />
            </div>

            <div className="pav-block">
              <div className="pav-label">
                <Palette size={14} strokeWidth={1.9} />
                <span>Fon rangi</span>
              </div>
              <div className="pav-colors" role="radiogroup" aria-label="Fon rangi">
                {AVATAR_BG_COLORS.map(c => {
                  const active = !customImageData && selectedBg === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`pav-color ${active ? 'is-active' : ''}`}
                      style={{ backgroundColor: c.hex, color: c.text }}
                      onClick={() => handleSelectBg(c.hex)}
                      title={c.name}
                    >
                      {active && <Check size={14} strokeWidth={2.6} />}
                    </button>
                  );
                })}
              </div>
              {customImageData && (
                <p className="pav-hint">Rang tanlasangiz, rasm o'rniga bosh harflaringiz ko'rinadi.</p>
              )}
            </div>

            <div className="pav-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleFileUpload}
              />
              <button
                type="button"
                className="pav-btn pav-btn-dark"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={16} strokeWidth={2} />
                <span>{customImageData ? 'Boshqa rasm yuklash' : 'Rasm yuklash'}</span>
              </button>
              {customImageData && (
                <button type="button" className="pav-btn pav-btn-ghost" onClick={handleRemovePhoto}>
                  <Trash2 size={15} strokeWidth={2} />
                  <span>Rasmni olib tashlash</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: PERSONAL INFO & SECURITY */}
        <div className="profile-section-card">
          <div className="profile-card-header">
            <div className="profile-card-header-left">
              <div className="profile-card-icon-wrap" style={{ background: '#fef3c7', color: '#d97706' }}>
                <UserRoundCog size={19} strokeWidth={1.9} />
              </div>
              <div>
                <h3 className="profile-card-title">Shaxsiy Ma'lumotlar</h3>
                <p className="profile-card-subtitle">Profil ma'lumotlari va xavfsizlik sozlamalari</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveAll} className="profile-form-grid">
            <div className="profile-form-group">
              <label>Ismingiz</label>
              <div className="profile-input-wrap">
                <UserRound size={16} strokeWidth={1.9} className="profile-input-icon" />
                <input
                  type="text"
                  className="profile-input with-icon"
                  placeholder="Ismingiz..."
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="profile-form-group">
              <label>Familiyangiz</label>
              <div className="profile-input-wrap">
                <UserRound size={16} strokeWidth={1.9} className="profile-input-icon" />
                <input
                  type="text"
                  className="profile-input with-icon"
                  placeholder="Familiyangiz..."
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
            </div>

            <div className="profile-form-group">
              <label>Telefon raqamingiz</label>
              <div className="profile-input-wrap">
                <Phone size={16} strokeWidth={1.9} className="profile-input-icon" />
                <input
                  type="text"
                  className="profile-input with-icon"
                  placeholder="+998 90 123 45 67"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="profile-form-group">
              <label>Email manzili</label>
              <div className="profile-input-wrap">
                <Mail size={16} strokeWidth={1.9} className="profile-input-icon" />
                <input
                  type="email"
                  className="profile-input with-icon"
                  placeholder="misol@odim.uz"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="profile-form-group">
              <label>Tizimdagi rolingiz</label>
              <div className="profile-input-wrap">
                <ShieldCheck size={16} strokeWidth={1.9} className="profile-input-icon" />
                <input
                  type="text"
                  className="profile-input with-icon"
                  value={cleanText(currentRole?.title || currentRole?.name || (isDiyor ? 'Super Admin' : 'Kassir'))}
                  disabled
                />
              </div>
            </div>

            <div className="profile-form-group">
              <label>Parolingiz</label>
              <div className="profile-pwd-box">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="profile-pwd-input"
                  placeholder="Parol..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="profile-pwd-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  title={showPassword ? "Yashirish" : "Ko'rsatish"}
                >
                  {showPassword ? <EyeOff size={16} strokeWidth={1.9} /> : <Eye size={16} strokeWidth={1.9} />}
                </button>
                <button
                  type="button"
                  className="profile-pwd-btn"
                  onClick={() => {
                    navigator.clipboard.writeText(password);
                    setCopiedPwd(true);
                    setTimeout(() => setCopiedPwd(false), 1800);
                    showToast("Parol nusxalandi!");
                  }}
                  title="Nusxalash"
                >
                  {copiedPwd ? <Check size={16} strokeWidth={2.2} /> : <Copy size={16} strokeWidth={1.9} />}
                </button>
              </div>
            </div>

            <div className="profile-form-submit">
              <button
                type="submit"
                className="profile-save-btn-top"
                disabled={isSaving}
                style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
              >
                {isSaving ? <Loader2 size={17} strokeWidth={2.2} className="profile-spin" /> : <CircleCheckBig size={17} strokeWidth={2.1} />}
                <span>{isSaving ? "Saqlanmoqda..." : "Barcha ma'lumotlarni saqlash"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
