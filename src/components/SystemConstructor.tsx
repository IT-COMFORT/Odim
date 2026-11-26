import React, { useState } from 'react';
import {
  RiCarLine,
  RiScissorsLine,
  RiMegaphoneLine,
  RiDropLine,
  RiCheckLine,
  RiAddLine,
  RiDeleteBinLine
} from 'react-icons/ri';
import './SystemConstructor.css';
import StageEditor from './StageEditor';
import { useAuth } from '../context/AuthContext';
import {
  type IndustryKey, type StageDef, defaultStagesFor, getStoredIndustry
} from '../utils/kanbanStages';

interface IndustryTemplate {
  id: IndustryKey; // same keys the Kanban board and the API use
  name: string;
  description: string;
  icon: React.ComponentType<{ size?: number }>;
  sampleCustomFields: string[];
}

interface CustomField {
  id: string;
  target: 'deal' | 'client';
  label: string;
  type: 'text' | 'number' | 'select' | 'date';
  required: boolean;
}

const INDUSTRIES: IndustryTemplate[] = [
  {
    id: 'avtosalon',
    name: 'Avtosalon va Servis',
    description: 'Avtomobillarni tanlash, test-drayv, kredit/lizing shartnomasi va kafolatli servis.',
    icon: RiCarLine,
    sampleCustomFields: ['Mashina modeli', 'Ishlab chiqarilgan yili', 'VIN kod', 'Kuzov rangi']
  },
  {
    id: 'beauty',
    name: 'Go\'zallik saloni va SPA',
    description: 'Masterlar bo\'yicha bron, xizmat ko\'rsatish, kosmetika sotuvi va mijozga qayta eslatma.',
    icon: RiScissorsLine,
    sampleCustomFields: ['Usta tanlovi', 'Soch/Teri turi', 'Oxirgi tashrif sanasi']
  },
  {
    id: 'agency',
    name: 'Reklama va Marketing agentligi',
    description: 'B2B mijozlar, brifing, tijorat taklifi, mediaplan va loyiha topshirish bosqichlari.',
    icon: RiMegaphoneLine,
    sampleCustomFields: ['Oylik reklama byudjeti', 'Soha yo\'nalishi', 'Maqsadli auditoriya']
  },
  {
    id: 'plumbing',
    name: 'Santexnika va Qurilish do\'koni',
    description: 'Chakana va ulgurji savdo, smeta hisoblash, ombordan yetkazib berish va o\'rnatish.',
    icon: RiDropLine,
    sampleCustomFields: ['Yetkazib berish manzili', 'Santexnik mutaxassis kerakmi', 'Ulgurji chegirma foizi']
  }
];

const INITIAL_CUSTOM_FIELDS: CustomField[] = [
  { id: 'cf-1', target: 'deal', label: 'Avtomobil modeli / Mahsulot artikuli', type: 'text', required: true },
  { id: 'cf-2', target: 'deal', label: 'Mijoz tomonidan to\'langan avans', type: 'number', required: false },
  { id: 'cf-3', target: 'client', label: 'Mijoz toifasi (VIP, Standart, B2B)', type: 'select', required: true },
  { id: 'cf-4', target: 'client', label: 'Mijozning tug\'ilgan kuni', type: 'date', required: false }
];

export default function SystemConstructor() {
  const { currentUser, isAdmin } = useAuth();
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryKey>(() => getStoredIndustry());
  const [activeStages, setActiveStages] = useState<StageDef[]>(() => defaultStagesFor(getStoredIndustry()));
  const [customFields, setCustomFields] = useState<CustomField[]>(INITIAL_CUSTOM_FIELDS);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // New field state
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState<'text' | 'number' | 'select' | 'date'>('text');
  const [fieldTarget, setFieldTarget] = useState<'deal' | 'client'>('deal');
  const [fieldRequired, setFieldRequired] = useState(false);

  const handleSelectIndustry = (id: IndustryKey) => {
    setSelectedIndustry(id);
    localStorage.setItem('odim_selected_industry', id);
    const ind = INDUSTRIES.find(i => i.id === id);
    setToastMsg(`Soha o'zgartirildi: "${ind?.name}". Kanban voronkasi avtomatik yangilandi!`);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleAddField = () => {
    if (!fieldLabel.trim()) return;
    const newField: CustomField = {
      id: `cf-${Date.now()}`,
      label: fieldLabel,
      type: fieldType,
      target: fieldTarget,
      required: fieldRequired
    };
    setCustomFields([...customFields, newField]);
    setFieldLabel('');
    setToastMsg(`Yangi maydon qo'shildi: "${newField.label}"`);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleDeleteField = (id: string) => {
    setCustomFields(customFields.filter(f => f.id !== id));
    setToastMsg('Maydon o\'chirildi');
    setTimeout(() => setToastMsg(null), 3000);
  };

  return (
    <div className="constructor-page-container">
      {toastMsg && (
        <div className="const-toast">
          <RiCheckLine size={18} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* HEADER */}
      <div className="const-header">
        <div>
          <h2 className="const-title">Tizim Konstruktori (1-Click Industry Builder)</h2>
          <span className="const-sub">Biznesingiz yo'nalishini tanlang — Odim CRM butun voronka, bosqichlar va kartalarni moslashtiradi</span>
        </div>
      </div>

      {/* 1-CLICK INDUSTRY TEMPLATES */}
      <div className="const-section">
        <h3 className="section-title">1. Tayyor soha shablonlari (Bitta bosish bilan almashtirish)</h3>
        <div className="industry-cards-grid">
          {INDUSTRIES.map((ind) => {
            const isSelected = selectedIndustry === ind.id;
            const Icon = ind.icon;
            return (
              <div
                key={ind.id}
                className={`industry-card ${isSelected ? 'active' : ''}`}
                onClick={() => handleSelectIndustry(ind.id)}
              >
                <div className="ic-top">
                  <div className="ic-icon-box">
                    <Icon size={24} />
                  </div>
                  {isSelected && (
                    <span className="ic-active-badge">
                      <RiCheckLine size={14} />
                      Faol soha
                    </span>
                  )}
                </div>

                <h4 className="ic-name">{ind.name}</h4>
                <p className="ic-desc">{ind.description}</p>

                <div className="ic-stages-box">
                  <span className="ic-stages-label">Voronka bosqichlari:</span>
                  <div className="ic-stages-pills">
                    {(isSelected ? activeStages : defaultStagesFor(ind.id)).map((stage, idx) => (
                      <span key={stage.id} className="ic-pill">{idx + 1}. {stage.title}</span>
                    ))}
                  </div>
                </div>

                <button className={`ic-select-btn ${isSelected ? 'active' : ''}`}>
                  {isSelected ? (
                    <>
                      <RiCheckLine size={16} />
                      <span>Tanlangan</span>
                    </>
                  ) : (
                    <span>Shablonni qo'llash</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* KANBAN STAGES */}
      <div className="const-section">
        <h3 className="section-title">2. Kanban bosqichlari</h3>
        <p className="section-desc">Bitimlar sahifasidagi ustunlarni qo'shing, nomini va rangini o'zgartiring, tartibini almashtiring. Sotuv bosqichiga o'tgan bitim "Sotildi" deb belgilanadi.</p>
        <StageEditor
          industry={selectedIndustry}
          industryName={INDUSTRIES.find(i => i.id === selectedIndustry)?.name || 'Soha'}
          actorId={currentUser?.id || ''}
          canEdit={isAdmin}
          onStagesChange={setActiveStages}
        />
      </div>

      {/* CUSTOM FIELDS CONSTRUCTOR */}
      <div className="const-section">
        <h3 className="section-title">3. Maxsus maydonlar konstruktori (Custom Fields Builder)</h3>
        <p className="section-desc">Mijoz kartochkasi yoki Bitim oynasida ko'rinadigan maxsus qo'shimcha maydonlarni sozlang</p>

        <div className="fields-builder-grid">
          {/* LEFT: ADD NEW FIELD FORM */}
          <div className="field-create-card">
            <h4 className="fcc-title">Yangi maydon kiritish</h4>

            <div className="fcc-field">
              <label>Qaysi bo'limga qo'shilsin?</label>
              <div className="target-toggle">
                <button
                  type="button"
                  className={`tt-btn ${fieldTarget === 'deal' ? 'active' : ''}`}
                  onClick={() => setFieldTarget('deal')}
                >
                  Bitim (Kanban) kartasiga
                </button>
                <button
                  type="button"
                  className={`tt-btn ${fieldTarget === 'client' ? 'active' : ''}`}
                  onClick={() => setFieldTarget('client')}
                >
                  Mijoz kartochkasiga
                </button>
              </div>
            </div>

            <div className="fcc-field">
              <label>Maydon nomi / Savol</label>
              <input
                type="text"
                placeholder="Masalan: Mashina VIN kodi yoki Manzil"
                value={fieldLabel}
                onChange={(e) => setFieldLabel(e.target.value)}
              />
            </div>

            <div className="fcc-field">
              <label>Ma'lumot turi (Field Type)</label>
              <select value={fieldType} onChange={(e) => setFieldType(e.target.value as CustomField['type'])}>
                <option value="text">Matn (Text)</option>
                <option value="number">Raqam (Number / Summa)</option>
                <option value="select">Tanlov ro'yxati (Dropdown)</option>
                <option value="date">Sana (Date)</option>
              </select>
            </div>

            <div className="fcc-checkbox-row">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={fieldRequired}
                  onChange={(e) => setFieldRequired(e.target.checked)}
                />
                <span>To'ldirilishi majburiy maydon</span>
              </label>
            </div>

            <button className="add-field-btn" onClick={handleAddField}>
              <RiAddLine size={18} />
              <span>Maydonni tizimga qo'shish</span>
            </button>
          </div>

          {/* RIGHT: CURRENT ACTIVE FIELDS LIST */}
          <div className="active-fields-card">
            <h4 className="fcc-title">Mavjud maxsus maydonlar ({customFields.length})</h4>

            <div className="fields-table-wrap">
              <table className="fields-table">
                <thead>
                  <tr>
                    <th>Maydon nomi</th>
                    <th>Qayerda</th>
                    <th>Turi</th>
                    <th>Majburiylik</th>
                    <th>Amal</th>
                  </tr>
                </thead>
                <tbody>
                  {customFields.map((f) => (
                    <tr key={f.id}>
                      <td><b>{f.label}</b></td>
                      <td>
                        <span className={`target-badge ${f.target}`}>
                          {f.target === 'deal' ? 'Bitim' : 'Mijoz'}
                        </span>
                      </td>
                      <td>
                        <span className="type-badge">
                          {f.type === 'text' ? 'Matn' : f.type === 'number' ? 'Raqam' : f.type === 'select' ? 'Tanlov' : 'Sana'}
                        </span>
                      </td>
                      <td>
                        {f.required ? (
                          <span className="req-badge yes">Ha (Majburiy)</span>
                        ) : (
                          <span className="req-badge no">Ixtiyoriy</span>
                        )}
                      </td>
                      <td>
                        <button className="del-field-btn" onClick={() => handleDeleteField(f.id)}>
                          <RiDeleteBinLine size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
