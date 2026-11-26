import React, { useState, useEffect } from 'react';
import { api, type IntegrationItem } from '../api';
import MetaAccountSelectorModal from './integrations/MetaAccountSelectorModal';
import TelegramWizardModal from './integrations/TelegramWizardModal';
import WhatsAppWizardModal from './integrations/WhatsAppWizardModal';
import SetupGuideModal from './integrations/SetupGuideModal';
import {
  RiTelegramLine,
  RiInstagramLine,
  RiFacebookCircleLine,
  RiWhatsappLine,
  RiSettings3Line,
  RiCheckLine,
  RiCloseLine,
  RiRefreshLine,
  RiFileCopyLine,
  RiExternalLinkLine,
  RiEyeLine,
  RiEyeOffLine,
  RiShieldCheckLine,
  RiFlashlightLine,
  RiChat1Line,
  RiUserAddLine,
  RiCheckboxCircleLine,
  RiErrorWarningLine,
  RiSignalTowerLine,
  RiRocketLine,
  RiArrowRightLine,
  RiQuestionLine,
  RiInformationLine,
  RiAlertLine,
  RiCheckDoubleLine,
  RiGlobalLine,
  RiServerLine,
  RiKey2Line,
  RiPulseLine
} from 'react-icons/ri';
import './IntegrationsView.css';

export default function IntegrationsView() {
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'all' | 'telegram' | 'instagram' | 'whatsapp' | 'facebook'>('all');
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Meta Universal OAuth & Account Selection State
  const [metaSessionId, setMetaSessionId] = useState<string | null>(null);
  const [metaSelectorOpen, setMetaSelectorOpen] = useState<boolean>(false);
  const [isLaunchingMetaOAuth, setIsLaunchingMetaOAuth] = useState<boolean>(false);
  const [metaTargetPlatform, setMetaTargetPlatform] = useState<'facebook' | 'instagram' | 'all'>('all');

  // Testing & Action State
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; latencyMs?: number } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // 1. Telegram & WhatsApp Wizards State
  const [telegramWizardOpen, setTelegramWizardOpen] = useState<boolean>(false);
  const [whatsAppWizardOpen, setWhatsAppWizardOpen] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [botTokenInput, setBotTokenInput] = useState<string>('');
  const [showBotToken, setShowBotToken] = useState<boolean>(false);
  const [botValidationLoading, setBotValidationLoading] = useState<boolean>(false);
  const [verifiedBot, setVerifiedBot] = useState<{ id: number; username: string; firstName: string } | null>(null);
  const [channelInput, setChannelInput] = useState<string>('');
  const [channelVerifyingLoading, setChannelVerifyingLoading] = useState<boolean>(false);
  const [verifiedChannel, setVerifiedChannel] = useState<{ id: string; title: string; username: string; canPostMessages: boolean } | null>(null);
  const [wizardTargetColumn, setWizardTargetColumn] = useState<string>('col-1');
  const [wizardAutoLead, setWizardAutoLead] = useState<boolean>(true);
  const [wizardSyncMessages, setWizardSyncMessages] = useState<boolean>(true);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [wizardSubmitting, setWizardSubmitting] = useState<boolean>(false);

  // 2. Multi-channel Setup Guide Modal State
  const [setupGuideOpen, setSetupGuideOpen] = useState<boolean>(false);
  const [guideChannel, setGuideChannel] = useState<'telegram' | 'whatsapp' | 'facebook' | 'instagram'>('telegram');

  const handleOpenGuide = (channel: string) => {
    setGuideChannel((channel as any) || 'telegram');
    setSetupGuideOpen(true);
  };

  // 3. Safe Disconnect Modal State
  const [disconnectModalItem, setDisconnectModalItem] = useState<IntegrationItem | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState<boolean>(false);

  // 4. Omnichannel Inbound Lead Simulator Modal State
  const [simulatorOpen, setSimulatorOpen] = useState<boolean>(false);
  const [simChannel, setSimChannel] = useState<string>('telegram');
  const [simSenderName, setSimSenderName] = useState<string>('Azizbek Rahimov');
  const [simPhone, setSimPhone] = useState<string>('+998 90 987 65 43');
  const [simUsername, setSimUsername] = useState<string>('@azizbek_uz');
  const [simMessageText, setSimMessageText] = useState<string>("Assalomu alaykum! Yangi avtomobil modellari va narxlari bo'yicha ma'lumot bera olasizmi?");
  const [simSubmitting, setSimSubmitting] = useState<boolean>(false);
  const [simSuccessResult, setSimSuccessResult] = useState<any | null>(null);

  // 5. General Configuration Modal State
  const [modalItem, setModalItem] = useState<IntegrationItem | null>(null);
  const [formConfig, setFormConfig] = useState<Record<string, any>>({});
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showSecret, setShowSecret] = useState<boolean>(false);

  // 6. Reset All Integrations & Flow Guide State
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [showFlowGuide, setShowFlowGuide] = useState<boolean>(false);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3800);
  };

  const handleResetAll = async () => {
    setIsResetting(true);
    try {
      const res = await api.resetIntegrations();
      if (res && res.success) {
        showToast("Barcha integratsiyalar boshlang'ich holatga qaytarildi!", 'success');
        setResetModalOpen(false);
        await loadData();
      } else {
        showToast(res.message || "Tozalashda xatolik yuz berdi", 'error');
      }
    } catch {
      showToast("Server bilan bog'lanishda xatolik", 'error');
    } finally {
      setIsResetting(false);
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getIntegrations();
      if (data && data.length > 0) {
        setIntegrations(data);
      }
    } catch (e) {
      console.error('Error loading integrations:', e);
      showToast("Integratsiyalarni yuklashda xatolik yuz berdi", 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Quick Active Toggle
  const handleToggleActive = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await api.toggleIntegration(id);
      if (res && res.success) {
        setIntegrations(prev =>
          prev.map(item =>
            item.id === id
              ? {
                  ...item,
                  isActive: res.isActive ?? !item.isActive,
                  status: (res.status as any) || (item.isActive ? 'disconnected' : 'connected')
                }
              : item
          )
        );
        showToast(
          res.isActive ? `${id.toUpperCase()} faollashtirildi!` : `${id.toUpperCase()} o'chirildi!`,
          'info'
        );
      }
    } catch {
      showToast("Holatni o'zgartirishda xatolik yuz berdi", 'error');
    }
  };

  // Test Ping
  const handleTestPing = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setTestingId(id);
    setTestResult(null);
    try {
      const res = await api.testIntegration(id);
      setTestResult(res);
      if (res.ok) {
        showToast(res.message || "Aloqa muvaffaqiyatli tekshirildi!", 'success');
        if (res.latencyMs !== undefined) {
          const latency = res.latencyMs;
          setIntegrations(prev =>
            prev.map(item =>
              item.id === id
                ? {
                    ...item,
                    stats: {
                      ...(item.stats || { totalMessages: 0, leadsGenerated: 0, latencyMs: 0 }),
                      latencyMs: latency
                    }
                  }
                : item
            )
          );
        }
      } else {
        showToast(res.message || "Ulanishda xatolik aniqlandi!", 'error');
      }
    } catch {
      showToast("Aloqa tekshirishda server xatosi yuz berdi", 'error');
    } finally {
      setTestingId(null);
    }
  };

  // Safe Disconnect Execution
  const executeSafeDisconnect = async () => {
    if (!disconnectModalItem) return;
    setIsDisconnecting(true);
    try {
      const res = await api.disconnectIntegration(disconnectModalItem.id);
      if (res && res.success) {
        setIntegrations(prev =>
          prev.map(item =>
            item.id === disconnectModalItem.id
              ? { ...item, isActive: false, status: 'disconnected' }
              : item
          )
        );
        showToast(res.message || `${disconnectModalItem.name} xavfsiz uzildi!`, 'info');
        setDisconnectModalItem(null);
      } else {
        showToast("Uzishda xatolik yuz berdi", 'error');
      }
    } catch {
      showToast("Server bilan bog'lanishda xatolik", 'error');
    } finally {
      setIsDisconnecting(false);
    }
  };

  // Copy helper
  const copyToClipboard = (text: string, keyName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    showToast("Nusxa olindi!", 'info');
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // ----------------- TELEGRAM 3-STEP WIZARD LOGIC -----------------
  const openTelegramWizard = () => {
    setWizardStep(1);
    setBotTokenInput('');
    setVerifiedBot(null);
    setChannelInput('');
    setVerifiedChannel(null);
    setWizardTargetColumn('col-1');
    setWizardAutoLead(true);
    setWizardSyncMessages(true);
    setWizardError(null);
    setTelegramWizardOpen(true);
  };

  const handleValidateBotStep = async () => {
    if (!botTokenInput.trim()) {
      setWizardError("Iltimos, @BotFather dan olingan bot tokenini kiriting.");
      return;
    }
    setWizardError(null);
    setBotValidationLoading(true);
    try {
      const res = await api.validateTelegramBot(botTokenInput.trim());
      if (res.ok && res.bot) {
        setVerifiedBot(res.bot);
        setWizardStep(2);
        showToast(res.message, 'success');
      } else {
        setWizardError(res.message || "Bot tokeni yaroqsiz.");
      }
    } catch (e) {
      setWizardError("Server bilan aloqa xatosi. Qaytadan urinib ko'ring.");
    } finally {
      setBotValidationLoading(false);
    }
  };

  const handleVerifyChannelStep = async () => {
    if (!channelInput.trim()) {
      setWizardError("Iltimos, kanal username (@kanal) yoki havolasini kiriting.");
      return;
    }
    setWizardError(null);
    setChannelVerifyingLoading(true);
    try {
      const res = await api.verifyTelegramChannel(botTokenInput.trim(), channelInput.trim());
      if (res.ok && res.channel) {
        setVerifiedChannel(res.channel);
        setWizardStep(3);
        showToast(res.message, 'success');
      } else {
        setWizardError(res.message || "Kanal yoki administrator huquqlarini tekshirib bo'lmadi.");
      }
    } catch (e) {
      setWizardError("Server bilan aloqa xatosi.");
    } finally {
      setChannelVerifyingLoading(false);
    }
  };

  const handleFinishTelegramConnection = async () => {
    if (!verifiedBot) return;
    setWizardSubmitting(true);
    setWizardError(null);
    try {
      const res = await api.connectTelegram({
        bot_token: botTokenInput.trim(),
        bot_username: `@${verifiedBot.username}`,
        bot_name: verifiedBot.firstName,
        channel_id: verifiedChannel?.id || '',
        channel_username: verifiedChannel?.username || '',
        channel_title: verifiedChannel?.title || 'Kanal',
        target_column: wizardTargetColumn,
        auto_lead: wizardAutoLead,
        sync_messages: wizardSyncMessages
      });

      if (res && res.success) {
        showToast(res.message || "Telegram muvaffaqiyatli ulandi!", 'success');
        setTelegramWizardOpen(false);
        loadData();
      } else {
        setWizardError(res.message || "Ulanishni saqlashda xatolik yuz berdi");
      }
    } catch {
      setWizardError("Server xatosi");
    } finally {
      setWizardSubmitting(false);
    }
  };

  // ----------------- UNIVERSAL META OAUTH & ACCOUNT SELECTION -----------------
  useEffect(() => {
    const handleMetaMessage = (event: MessageEvent) => {
      if (event.data?.type === 'META_AUTH_SUCCESS') {
        setIsLaunchingMetaOAuth(false);
        if (event.data.sessionId) {
          setMetaSessionId(event.data.sessionId);
          if (event.data.platform && (event.data.platform === 'facebook' || event.data.platform === 'instagram')) {
            setMetaTargetPlatform(event.data.platform);
          }
          setMetaSelectorOpen(true);
        }
      } else if (event.data?.type === 'META_AUTH_ERROR') {
        setIsLaunchingMetaOAuth(false);
        showToast(event.data.error || "Meta avtorizatsiyasida xatolik yuz berdi", 'error');
      }
    };

    window.addEventListener('message', handleMetaMessage);
    return () => window.removeEventListener('message', handleMetaMessage);
  }, []);

  const handleLaunchMetaOAuth = async (platform: 'facebook' | 'instagram' | 'all' = 'all') => {
    setIsLaunchingMetaOAuth(true);
    setMetaTargetPlatform(platform);
    try {
      const res = await api.getMetaConnectUrl(platform);
      if (res && res.success && res.authUrl) {
        const width = 650;
        const height = 750;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top = window.screenY + (window.outerHeight - height) / 2;
        const urlToOpen = res.authUrl.startsWith('http') ? res.authUrl : `${window.location.origin}${res.authUrl}`;
        window.open(
          urlToOpen,
          'MetaOAuthPopup',
          `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes`
        );
      } else {
        // Fallback to instant mock session so user can test the modal directly
        const mockRes = await api.createMetaMockSession();
        if (mockRes.success && mockRes.sessionId) {
          setMetaSessionId(mockRes.sessionId);
          setMetaSelectorOpen(true);
          const feedbackMsg = platform === 'facebook'
            ? "Facebook sahifalar tahlil qilindi!"
            : platform === 'instagram'
            ? "Instagram hisoblar tahlil qilindi!"
            : "Meta sahifalar tahlil qilindi!";
          showToast(feedbackMsg, 'info');
        } else {
          showToast("Meta ulanishini boshlab bo'lmadi", 'error');
        }
      }
    } catch {
      showToast("Server bilan bog'lanishda xato", 'error');
    } finally {
      setIsLaunchingMetaOAuth(false);
    }
  };

  const handleMetaAccountSuccess = (pageName: string, igName?: string) => {
    setMetaSelectorOpen(false);
    setMetaSessionId(null);
    let msg = "";
    if (metaTargetPlatform === 'facebook') {
      msg = `🎉 Faqat Facebook sahifa '${pageName}' muvaffaqiyatli ulandi!`;
    } else if (metaTargetPlatform === 'instagram') {
      msg = `🎉 Faqat Instagram hisobi '${igName || pageName}' muvaffaqiyatli ulandi!`;
    } else {
      msg = `🎉 Facebook sahifa '${pageName}'`;
      if (igName) msg += ` va Instagram '${igName}'`;
      msg += ` muvaffaqiyatli ulandi!`;
    }
    showToast(msg, 'success');
    loadData();
  };

  // ----------------- SIMULATOR SUBMISSION -----------------
  const handleRunSimulator = async () => {
    if (!simSenderName.trim() || !simMessageText.trim()) {
      showToast("Mijoz ismi va murojaat matnini kiriting", 'error');
      return;
    }
    setSimSubmitting(true);
    setSimSuccessResult(null);
    try {
      const res = await api.simulateInboundLead({
        channel: simChannel,
        sender_name: simSenderName.trim(),
        phone: simPhone.trim(),
        username: simUsername.trim(),
        message_text: simMessageText.trim(),
        industry: 'avtosalon',
        target_column: 'col-1'
      });
      if (res && res.success) {
        setSimSuccessResult(res);
        showToast(res.message, 'success');
        loadData();
      } else {
        showToast(res.message || "Xatolik yuz berdi", 'error');
      }
    } catch {
      showToast("Server bilan aloqa xatosi", 'error');
    } finally {
      setSimSubmitting(false);
    }
  };

  // ----------------- QUICK LIVE TEST SIMULATION -----------------
  const handleQuickSimulateChannel = async (channelId: string, channelName: string) => {
    try {
      showToast(`${channelName}dan jonli xabar sinovi yuborilmoqda...`, 'info');
      const testNames: Record<string, string> = {
        instagram: 'Madina Karimova (Instagram Direct)',
        facebook: 'Jasur Beknazarov (Facebook Messenger)',
        telegram: 'Temur Xoliqov (Telegram)',
        whatsapp: 'Dilshod Rahmatov (WhatsApp)'
      };
      const testTexts: Record<string, string> = {
        instagram: "Assalomu alaykum! Profilingizdagi tovarlar narxlari bo'yicha ma'lumot bera olasizmi? Yetkazib berish bormi?",
        facebook: "Salom! Reklamangizni ko'rib yozayotgandim, narxlar bilan tanishsam bo'ladimi?",
        telegram: "Assalomu alaykum! Yangi chegirmalar haqida ma'lumot olmoqchiman.",
        whatsapp: "Assalomu alaykum! Yangi mahsulot buyurtma qilmoqchiman."
      };

      const res = await api.simulateInboundLead({
        channel: channelId,
        sender_name: testNames[channelId] || `${channelName} Mijoz`,
        phone: '+998 90 123 45 67',
        username: `@${channelId}_mijoz`,
        message_text: testTexts[channelId] || "Assalomu alaykum! Narxlar haqida ma'lumot bera olasizmi?",
        industry: 'avtosalon',
        target_column: 'col-1'
      });

      if (res && res.success) {
        showToast(`🎉 ${channelName}dan yangi xabar Yagona Inbox va Savdo (Kanban)ga muvaffaqiyatli uzatildi!`, 'success');
        loadData();
      } else {
        showToast(res.message || "Xabar yuborishda xatolik yuz berdi", 'error');
      }
    } catch {
      showToast("Server bilan aloqa xatosi", 'error');
    }
  };

  // ----------------- GENERAL MODAL CONFIG -----------------
  const openConfigModal = (item: IntegrationItem) => {
    setModalItem(item);
    setFormConfig({ ...(item.config || {}) });
    setShowSecret(false);
    setTestResult(null);
  };

  const closeConfigModal = () => {
    setModalItem(null);
    setFormConfig({});
    setTestResult(null);
  };

  const handleSaveModal = async () => {
    if (!modalItem) return;
    setIsSaving(true);
    try {
      if (modalItem.id === 'whatsapp') {
        const res = await api.connectWhatsApp({
          phone_number_id: formConfig.phone_number_id || '104928174829102',
          waba_id: formConfig.waba_id || '982348571029384',
          access_token: formConfig.access_token || '',
          phone_number: formConfig.phone_number || '+998 90 123 45 67',
          business_name: formConfig.business_name || 'Odim Business',
          auto_lead: formConfig.auto_lead !== false
        });
        if (res && res.success) {
          showToast(res.message, 'success');
          closeConfigModal();
          loadData();
          return;
        }
      }

      const res = await api.updateIntegration(modalItem.id, {
        config_data: formConfig,
        is_active: modalItem.isActive,
        status: modalItem.status
      });

      if (res && res.success) {
        setIntegrations(prev =>
          prev.map(i => (i.id === modalItem.id ? { ...i, config: { ...formConfig } } : i))
        );
        showToast(`${modalItem.name} sozlamalari muvaffaqiyatli saqlandi!`, 'success');
        closeConfigModal();
      } else {
        showToast(res.message || "Saqlashda xatolik yuz berdi", 'error');
      }
    } catch {
      showToast("Server bilan bog'lanishda xatolik", 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Provider Info Helper
  const getProviderInfo = (provider: string) => {
    switch (provider) {
      case 'telegram':
        return {
          icon: RiTelegramLine,
          brandClass: 'brand-telegram',
          badgeColor: '#0284c7',
          title: 'Telegram Bot & Kanallar',
          subtitle: "3-bosqichli avtomatlashtirilgan ulanish va kanallardan uzluksiz avto-lidlar oqimi",
          features: ['3-Bosqichli Wizard', 'Kanal va Guruhlarga avto-post', 'Avto-Bitim generatsiyasi', 'Real-time Webhook']
        };
      case 'instagram':
        return {
          icon: RiInstagramLine,
          brandClass: 'brand-instagram',
          badgeColor: '#E1306C',
          title: 'Instagram Direct & Izohlar',
          subtitle: "Direct xabarlar, Stories reaksiyalari va post izohlaridan avtomatik bitimlar",
          features: ['1-Click Meta OAuth', 'Direct xabarlar Inboxda', 'Post izohlaridan lid ochish', 'Auto-Discovery']
        };
      case 'facebook':
        return {
          icon: RiFacebookCircleLine,
          brandClass: 'brand-facebook',
          badgeColor: '#1877F2',
          title: 'Facebook Messenger & Leads',
          subtitle: "Facebook Page xabarlari va Lead Ads (reklama formasi) arizalari integratsiyasi",
          features: ['Messenger ikki tomonlama chat', 'Lead Ads avto-import', 'Sahifa postlari monitoringi']
        };
      case 'whatsapp':
        return {
          icon: RiWhatsappLine,
          brandClass: 'brand-whatsapp',
          badgeColor: '#10B981',
          title: 'WhatsApp Business Cloud API',
          subtitle: "Rasmiy Cloud API v21.0 orqali xalqaro va mahalliy mijozlar bilan rasmiy aloqa",
          features: ['Cloud API v21.0', 'Tasdiqlangan shablonlar', "Avto-o'qildi (Blue Check)", '24/7 Avto-javob']
        };
      default:
        return {
          icon: RiSignalTowerLine,
          brandClass: 'brand-default',
          badgeColor: '#6366F1',
          title: provider,
          subtitle: "Integratsiya kanali",
          features: ['Sinxronizatsiya']
        };
    }
  };

  // Stats calculation
  const totalConnected = integrations.filter(i => i.isActive).length;
  const totalMsgs = integrations.reduce((acc, curr) => acc + (curr.stats?.totalMessages || 0), 0);
  const totalLds = integrations.reduce((acc, curr) => acc + (curr.stats?.leadsGenerated || 0), 0);
  const avgPing = Math.round(
    integrations
      .filter(i => i.isActive && i.stats?.latencyMs)
      .reduce((acc, curr, _, arr) => acc + (curr.stats?.latencyMs || 0) / arr.length, 0)
  ) || 42;

  // Single active item for detailed channel tab view
  const singleChannelItem = integrations.find(i => i.id === activeTab);

  return (
    <div className="odim-integrations-wrapper">
      {/* Toast Notification */}
      {toastMsg && (
        <div className={`odim-toast odim-toast-${toastMsg.type}`}>
          {toastMsg.type === 'success' && <RiCheckboxCircleLine size={18} />}
          {toastMsg.type === 'error' && <RiErrorWarningLine size={18} />}
          {toastMsg.type === 'info' && <RiCheckLine size={18} />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* 1. CLEAN MODERN HEADER */}
      <div className="odim-integ-hero">
        <div className="hero-mesh-glow" />
        <div className="hero-inner">
          <div className="hero-text-block">
            <div className="hero-badge-pill">
              <span className="beacon-indicator" />
              <span>Omnichannel Aloqa Markazi</span>
            </div>
            <h1 className="hero-title">Yagona Muloqot va Avto-Savdo Tizimi</h1>
            <p className="hero-description">
              Telegram, Instagram, WhatsApp va Facebook hisoblaringizni CRM bilan bog'lang. Mijozlar yozgan har bir xabar avtomatik tarzda <strong>Yagona Inbox</strong> va <strong>Savdo (Kanban)</strong> tizimiga lid bo'lib tushadi.
            </p>

            <div className="hero-quick-kpis">
              <div className="quick-kpi-chip">
                <span className={`kpi-dot ${totalConnected > 0 ? 'active' : ''}`} />
                <span><strong>{totalConnected} / {integrations.length}</strong> kanal faol</span>
              </div>
              <div className="quick-kpi-chip">
                <RiChat1Line size={14} color="#2563eb" />
                <span><strong>{totalMsgs.toLocaleString()}</strong> ta xabar</span>
              </div>
              <div className="quick-kpi-chip">
                <RiRocketLine size={14} color="#10b981" />
                <span><strong>{totalLds}</strong> ta avto-lid</span>
              </div>
              <div className="quick-kpi-chip">
                <RiShieldCheckLine size={14} color="#6366f1" />
                <span>AES-256-GCM Shifrlangan</span>
              </div>
            </div>
          </div>

          <div className="hero-action-cluster">
            <a href="/chat/inbox" className="odim-btn odim-btn-primary glow">
              <RiChat1Line size={16} />
              <span>Yagona Inbox</span>
              <RiExternalLinkLine size={14} />
            </a>

            <button
              type="button"
              className="odim-btn odim-btn-secondary"
              onClick={() => setSimulatorOpen(true)}
              title="Test murojaat simulyatsiyasi"
            >
              <RiRocketLine size={16} />
              <span>Xabarni Sinash</span>
            </button>

            <button
              type="button"
              className="odim-btn odim-btn-ghost icon-only-btn"
              onClick={loadData}
              disabled={isLoading}
              title="Ma'lumotlarni yangilash"
            >
              <RiRefreshLine size={17} className={isLoading ? 'integ-spin' : ''} />
            </button>

            <button
              type="button"
              className="odim-btn odim-btn-ghost-danger icon-only-btn"
              onClick={() => setResetModalOpen(true)}
              title="Integratsiyalarni tozalash (Reset)"
            >
              <RiRefreshLine size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. CHIC CHANNEL SELECTOR TABS */}
      <div className="odim-tab-nav-container">
        <div className="odim-tab-nav">
          <button
            type="button"
            className={`odim-tab-item ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            <RiGlobalLine size={16} />
            <span>Barcha Kanallar ({integrations.length})</span>
          </button>

          <button
            type="button"
            className={`odim-tab-item tab-telegram ${activeTab === 'telegram' ? 'active' : ''}`}
            onClick={() => setActiveTab('telegram')}
          >
            <RiTelegramLine size={17} />
            <span>Telegram Bot & Kanal</span>
            {integrations.find(i => i.id === 'telegram')?.isActive && <span className="tab-dot active" />}
          </button>

          <button
            type="button"
            className={`odim-tab-item tab-instagram ${activeTab === 'instagram' ? 'active' : ''}`}
            onClick={() => setActiveTab('instagram')}
          >
            <RiInstagramLine size={17} />
            <span>Instagram Direct</span>
            {integrations.find(i => i.id === 'instagram')?.isActive && <span className="tab-dot active" />}
          </button>

          <button
            type="button"
            className={`odim-tab-item tab-whatsapp ${activeTab === 'whatsapp' ? 'active' : ''}`}
            onClick={() => setActiveTab('whatsapp')}
          >
            <RiWhatsappLine size={17} />
            <span>WhatsApp Business</span>
            {integrations.find(i => i.id === 'whatsapp')?.isActive && <span className="tab-dot active" />}
          </button>

          <button
            type="button"
            className={`odim-tab-item tab-facebook ${activeTab === 'facebook' ? 'active' : ''}`}
            onClick={() => setActiveTab('facebook')}
          >
            <RiFacebookCircleLine size={17} />
            <span>Facebook Messenger</span>
            {integrations.find(i => i.id === 'facebook')?.isActive && <span className="tab-dot active" />}
          </button>
        </div>
      </div>

      {/* 3. CONTENT AREA: ALL CHANNELS GRID OR DETAILED DEDICATED CHANNEL VIEW */}
      {activeTab === 'all' ? (
        <div className="odim-channels-grid">
          {integrations.map(item => {
            const info = getProviderInfo(item.provider);
            const Icon = info.icon;
            const isTestingThis = testingId === item.id;
            const accountHandle = item.isActive
              ? (item.config?.account_username || item.config?.bot_username || item.config?.channel_title || item.config?.page_name || item.config?.phone_number || 'Faol hisob')
              : null;

            return (
              <div
                key={item.id}
                className={`odim-channel-card ${info.brandClass} ${item.isActive ? 'is-connected' : 'is-disconnected'}`}
              >
                {/* 1. Card Top Bar */}
                <div className="channel-card-top">
                  <div className="brand-profile-wrap">
                    <div className="brand-logo-badge">
                      <Icon size={24} color="#ffffff" />
                    </div>
                    <div className="brand-identity">
                      <h3 className="brand-title">{item.name}</h3>
                      <div className="brand-subtext">
                        {item.isActive ? (
                          <span className="connected-handle-pill">
                            <RiShieldCheckLine size={13} color="#10B981" />
                            <span>{accountHandle}</span>
                          </span>
                        ) : (
                          <span className="disconnected-sub-label">Ulanmagan</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="card-status-pill-wrap">
                    <span className={`channel-status-pill ${item.isActive ? 'pill-active' : 'pill-inactive'}`}>
                      <span className="status-bullet" />
                      {item.isActive ? 'Ulangan' : 'Ulanmagan'}
                    </span>
                  </div>
                </div>

                {/* 2. Channel Description */}
                <p className="channel-card-desc">{info.subtitle}</p>

                {/* 3. Capability Feature Chips */}
                <div className="channel-chips-row">
                  {info.features.slice(0, 3).map((feat, idx) => (
                    <span key={idx} className="channel-feature-chip">
                      <RiCheckLine size={13} className="chip-icon-check" />
                      <span>{feat}</span>
                    </span>
                  ))}
                </div>

                {/* 4. Activity & Metrics Strip */}
                <div className="channel-metrics-bar">
                  {item.isActive ? (
                    <>
                      <div className="metric-cell">
                        <span className="metric-label">Xabarlar</span>
                        <strong className="metric-val">{item.stats?.totalMessages?.toLocaleString() || 0} ta</strong>
                      </div>
                      <div className="metric-v-divider" />
                      <div className="metric-cell">
                        <span className="metric-label">Avto-Lid (Kanban)</span>
                        <strong className="metric-val highlight">{item.stats?.leadsGenerated || 0} ta lid</strong>
                      </div>
                      <div className="metric-v-divider" />
                      <div className="metric-cell">
                        <span className="metric-label">Aloqa</span>
                        <strong className="metric-val ping-val">
                          {item.stats?.latencyMs ? `${item.stats.latencyMs}ms` : 'Faol'}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <div className="disconnected-perks-strip">
                      <span className="perk-bullet">⚡ 1 bosqichli ulanish</span>
                      <span className="perk-sep">·</span>
                      <span className="perk-bullet">🔒 AES-256 shifrlangan</span>
                      <span className="perk-sep">·</span>
                      <span className="perk-bullet">🎯 Avto-voronka</span>
                    </div>
                  )}
                </div>

                {/* 5. Balanced Unified Card Footer */}
                <div className="channel-card-footer">
                  {!item.isActive ? (
                    <div className="footer-action-connect">
                      {item.id === 'telegram' && (
                        <button
                          type="button"
                          className="btn-connect-cta btn-telegram-cta"
                          onClick={openTelegramWizard}
                        >
                          <RiTelegramLine size={18} />
                          <span>Telegramni Ulash</span>
                        </button>
                      )}
                      {item.id === 'instagram' && (
                        <button
                          type="button"
                          className="btn-connect-cta btn-instagram-cta"
                          onClick={() => handleLaunchMetaOAuth('instagram')}
                          disabled={isLaunchingMetaOAuth}
                        >
                          <RiInstagramLine size={18} />
                          <span>{isLaunchingMetaOAuth ? "Kutilmoqda..." : "Instagramni Ulash"}</span>
                        </button>
                      )}
                      {item.id === 'whatsapp' && (
                        <button
                          type="button"
                          className="btn-connect-cta btn-whatsapp-cta"
                          onClick={() => setWhatsAppWizardOpen(true)}
                        >
                          <RiWhatsappLine size={18} />
                          <span>WhatsAppni Ulash</span>
                        </button>
                      )}
                      {item.id === 'facebook' && (
                        <button
                          type="button"
                          className="btn-connect-cta btn-facebook-cta"
                          onClick={() => handleLaunchMetaOAuth('facebook')}
                          disabled={isLaunchingMetaOAuth}
                        >
                          <RiFacebookCircleLine size={18} />
                          <span>{isLaunchingMetaOAuth ? "Kutilmoqda..." : "Facebookni Ulash"}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn-guide-helper"
                        onClick={() => handleOpenGuide(item.id)}
                        title={`${item.name} sozlash yo'riqnomasi`}
                      >
                        <RiQuestionLine size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="footer-action-connected">
                      <button
                        type="button"
                        className="btn-action-ping"
                        disabled={isTestingThis}
                        onClick={(e) => handleTestPing(item.id, e)}
                        title="Meta Graph API aloqasi va tezligini tekshirish"
                      >
                        <RiPulseLine size={15} className={isTestingThis ? 'integ-spin' : ''} />
                        <span>{isTestingThis ? '...' : 'Ping'}</span>
                      </button>

                      <div className="footer-connected-right">
                        {item.id === 'telegram' ? (
                          <button
                            type="button"
                            className="btn-action-manage"
                            onClick={openTelegramWizard}
                          >
                            <RiSettings3Line size={15} />
                            <span>Sozlash</span>
                          </button>
                        ) : item.id === 'whatsapp' ? (
                          <button
                            type="button"
                            className="btn-action-manage"
                            onClick={() => setWhatsAppWizardOpen(true)}
                          >
                            <RiSettings3Line size={15} />
                            <span>Sozlash</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-action-manage"
                            onClick={() => openConfigModal(item)}
                          >
                            <RiSettings3Line size={15} />
                            <span>Sozlash</span>
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn-action-disconnect"
                          onClick={() => setDisconnectModalItem(item)}
                          title="Xavfsiz uzish"
                        >
                          <RiCloseLine size={15} />
                          <span>Uzish</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

        </div>
      ) : (
        /* DEDICATED CHANNEL WORKSPACE TAB (DEEP DIVE VIEW) */
        singleChannelItem && (() => {
          const info = getProviderInfo(singleChannelItem.provider);
          const Icon = info.icon;
          const isTestingThis = testingId === singleChannelItem.id;

          return (
            <div className="odim-single-channel-view">
              <div className={`single-hero-card ${info.brandClass}`}>
                <div className="single-hero-left">
                  <div className="single-brand-icon">
                    <Icon size={38} />
                  </div>
                  <div>
                    <div className="single-title-row">
                      <h2>{singleChannelItem.name}</h2>
                      <span className={`channel-status-badge ${singleChannelItem.isActive ? 'status-active' : 'status-inactive'}`}>
                        <span className="beacon-indicator" />
                        {singleChannelItem.isActive ? 'Faol Ulangan' : 'Ulanmagan'}
                      </span>
                    </div>
                    <p className="single-desc">{info.subtitle}</p>
                    <div className="single-metadata-tags">
                      <span>Oxirgi sinxronizatsiya: <strong>{singleChannelItem.lastSync || 'Hozir'}</strong></span>
                      <span>·</span>
                      <span>Xavfsiz Token: <strong>AES-256-GCM Shifrlangan</strong></span>
                    </div>
                  </div>
                </div>

                <div className="single-hero-actions">
                  {!singleChannelItem.isActive ? (
                    singleChannelItem.id === 'telegram' ? (
                      <button type="button" className="cta-connect-btn telegram-cta" onClick={openTelegramWizard}>
                        <RiTelegramLine size={18} />
                        <span>Telegramni Ulash</span>
                      </button>
                    ) : singleChannelItem.id === 'instagram' ? (
                      <button
                        type="button"
                        className="cta-connect-btn instagram-cta"
                        onClick={() => handleLaunchMetaOAuth('instagram')}
                        disabled={isLaunchingMetaOAuth}
                      >
                        <RiInstagramLine size={18} />
                        <span>Instagramni Ulash</span>
                      </button>
                    ) : singleChannelItem.id === 'facebook' ? (
                      <button
                        type="button"
                        className="cta-connect-btn facebook-cta"
                        onClick={() => handleLaunchMetaOAuth('facebook')}
                        disabled={isLaunchingMetaOAuth}
                      >
                        <RiFacebookCircleLine size={18} />
                        <span>Facebook Sahifani Ulash</span>
                      </button>
                    ) : (
                      <button type="button" className="cta-connect-btn whatsapp-cta" onClick={() => setWhatsAppWizardOpen(true)}>
                        <RiWhatsappLine size={18} />
                        <span>WhatsAppni Ulash</span>
                      </button>
                    )
                  ) : (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="button" className="manage-btn ping-btn" onClick={() => handleTestPing(singleChannelItem.id)}>
                        <RiPulseLine size={16} className={isTestingThis ? 'integ-spin' : ''} />
                        <span>Ulanishni Tekshirish</span>
                      </button>
                      {singleChannelItem.id === 'telegram' && (
                        <button
                          type="button"
                          className="manage-btn config-btn"
                          onClick={openTelegramWizard}
                          title="Telegram sozlamalarini yangilash"
                        >
                          <RiSettings3Line size={16} />
                          <span>Sozlash</span>
                        </button>
                      )}
                      {singleChannelItem.id === 'whatsapp' && (
                        <button
                          type="button"
                          className="manage-btn config-btn"
                          onClick={() => setWhatsAppWizardOpen(true)}
                          title="WhatsApp sozlamalarini yangilash"
                        >
                          <RiSettings3Line size={16} />
                          <span>Sozlash</span>
                        </button>
                      )}
                      {(singleChannelItem.id === 'instagram' || singleChannelItem.id === 'facebook') && (
                        <button
                          type="button"
                          className="manage-btn config-btn"
                          onClick={() => handleLaunchMetaOAuth(singleChannelItem.id as 'instagram' | 'facebook')}
                          disabled={isLaunchingMetaOAuth}
                          title="Meta orqali hisobni qayta avtorizatsiyalash"
                        >
                          <RiRefreshLine size={16} className={isLaunchingMetaOAuth ? 'integ-spin' : ''} />
                          <span>Qayta Bog'lash</span>
                        </button>
                      )}
                      <button type="button" className="manage-btn disconnect-btn" onClick={() => setDisconnectModalItem(singleChannelItem)}>
                        <span>Xavfsiz Uzish</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {!singleChannelItem.isActive ? (
                /* 1. DISCONNECTED STATE SHOWCASE (NO TECHNICAL INPUTS) */
                <div className="disconnected-showcase-card">
                  <div className="showcase-header">
                    <div className="showcase-icon-wrapper" style={{ background: singleChannelItem.id === 'instagram' ? 'linear-gradient(135deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)' : (singleChannelItem.id === 'facebook' ? '#1877F2' : '#0088cc') }}>
                      <Icon size={36} color="#ffffff" />
                    </div>
                    <div>
                      <h3>{singleChannelItem.name} hisobini ulang</h3>
                      <p className="showcase-sub">
                        {singleChannelItem.id === 'instagram'
                          ? "Instagram Professional (Biznes yoki Creator) profilingizni Odim CRM bilan rasmiy Meta avtorizatsiyasi orqali bir marta bosishda ulang. Hech qanday token yoki webhook kiritish shart emas."
                          : singleChannelItem.id === 'facebook'
                          ? "Facebook Biznes sahifangizni ulang va Messenger xabarlarini hamda Lead Ads arizalarini to'g'ridan-to'g'ri CRM ga qabul qiling."
                          : "Kanalni faollashtiring va mijozlar bilan muloqotni boshlang."}
                      </p>
                    </div>
                  </div>

                  <div className="showcase-features-grid">
                    <div className="showcase-feature-box">
                      <div className="feature-icon-badge">⚡</div>
                      <div>
                        <h4>1 Bosqichli OAuth Ulanish</h4>
                        <p>Faqatgina Meta orqali hisobingizga kirasiz, qolgan barcha sozlamalarni Odim serveri avtomatik bajaradi.</p>
                      </div>
                    </div>
                    <div className="showcase-feature-box">
                      <div className="feature-icon-badge">💬</div>
                      <div>
                        <h4>Yagona Inbox Markazi</h4>
                        <p>Direct xabarlari, Stories reaksiyalari va izohlar barcha operatorlar uchun umumiy chat markazida jamlanadi.</p>
                      </div>
                    </div>
                    <div className="showcase-feature-box">
                      <div className="feature-icon-badge">🎯</div>
                      <div>
                        <h4>Avtomatik Bitimlar (Kanban)</h4>
                        <p>Har bir yangi murojaat qilgan mijoz avtomatik tarzda Savdo voronkasining 1-bosqichiga yangi lid bo'lib tushadi.</p>
                      </div>
                    </div>
                    <div className="showcase-feature-box">
                      <div className="feature-icon-badge">🔒</div>
                      <div>
                        <h4>AES-256-GCM Xavfsizlik</h4>
                        <p>Barcha hisob kalitlari harbiy darajadagi AES-256-GCM shifrlash algoritmi bilan xavfsiz saqlanadi.</p>
                      </div>
                    </div>
                  </div>

                  <div className="showcase-cta-bar">
                    {singleChannelItem.id === 'instagram' ? (
                      <button
                        type="button"
                        className="odim-btn odim-btn-primary glow lg-cta-btn"
                        onClick={() => handleLaunchMetaOAuth('instagram')}
                        disabled={isLaunchingMetaOAuth}
                      >
                        {isLaunchingMetaOAuth ? (
                          <>
                            <RiPulseLine size={20} className="integ-spin" />
                            <span>Meta orqali avtorizatsiya kutilmoqda...</span>
                          </>
                        ) : (
                          <>
                            <RiInstagramLine size={20} />
                            <span>Instagramni Ulash (Meta orqali)</span>
                          </>
                        )}
                      </button>
                    ) : singleChannelItem.id === 'facebook' ? (
                      <button
                        type="button"
                        className="odim-btn odim-btn-primary glow lg-cta-btn"
                        onClick={() => handleLaunchMetaOAuth('facebook')}
                        disabled={isLaunchingMetaOAuth}
                      >
                        <RiFacebookCircleLine size={20} />
                        <span>Facebook Sahifani Ulash</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="odim-btn odim-btn-primary glow lg-cta-btn"
                        onClick={openTelegramWizard}
                      >
                        <RiTelegramLine size={20} />
                        <span>Telegram Ulagichni Boshlash</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* 2. CONNECTED STATE: Detailed Configuration Grid */
                <>
                  <div className="single-details-grid">
                {/* Panel 1: Profile & Integration Status */}
                <div className="detail-panel-card">
                  <div className="panel-title-row">
                    <Icon size={24} />
                    <h4>
                      {singleChannelItem.id === 'instagram'
                        ? "Ulangan Instagram Biznes Profili"
                        : singleChannelItem.id === 'facebook'
                        ? "Ulangan Facebook Biznes Sahifasi"
                        : singleChannelItem.id === 'telegram'
                        ? "Ulangan Telegram Bot & Kanal"
                        : "Ulangan WhatsApp Business"}
                    </h4>
                    <span className="live-status-pill">
                      <span className="beacon-indicator" /> Faol Bog'langan
                    </span>
                  </div>
                  <p className="panel-sub">
                    {singleChannelItem.id === 'instagram'
                      ? "Instagram Direct xabarlari, Stories reaksiyalari va post izohlari avtomatik Odim CRM ga qabul qilinadi."
                      : singleChannelItem.id === 'facebook'
                      ? "Facebook Messenger xabarlari va Lead Ads arizalari avtomatik CRM ga yuklab olinadi."
                      : singleChannelItem.id === 'telegram'
                      ? "Botga yozilgan xabarlar va kanal arizalari to'g'ridan-to'g'ri CRM ga tushadi."
                      : "WhatsApp Business orqali kiruvchi xabarlar avtomatik boshqariladi."}
                  </p>

                  <div className="profile-spec-list">
                    {singleChannelItem.id === 'instagram' && (
                      <>
                        <div className="profile-spec-item">
                          <span className="spec-label">Instagram Profili:</span>
                          <strong className="spec-value ig-highlight">
                            {singleChannelItem.config?.account_username || '@odim.crm'}
                          </strong>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Akkaunt Nomi:</span>
                          <span className="spec-value">
                            {singleChannelItem.config?.account_name || 'Instagram Biznes Akkaunt'}
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Bog'langan Facebook Sahifa:</span>
                          <span className="spec-value">
                            {singleChannelItem.config?.page_name || 'Odim CRM Biznes Sahifa'}
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Qabul qilinayotgan signallar:</span>
                          <span className="spec-value meta-badges-group">
                            <span className="tag-badge">Direct Xabarlar (DM)</span>
                            <span className="tag-badge">Stories Reaksiyalari</span>
                            <span className="tag-badge">Post Izohlari</span>
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Sinxronizatsiya Protokoli:</span>
                          <span className="spec-value">
                            Meta Graph API v21.0 (Avtomatik 24/7)
                          </span>
                        </div>
                      </>
                    )}

                    {singleChannelItem.id === 'facebook' && (
                      <>
                        <div className="profile-spec-item">
                          <span className="spec-label">Facebook Sahifa Nomi:</span>
                          <strong className="spec-value fb-highlight">
                            {singleChannelItem.config?.page_name || 'Odim CRM Biznes Sahifa'}
                          </strong>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Facebook Page ID:</span>
                          <span className="spec-value">
                            {singleChannelItem.config?.page_id || '104928174829102'}
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Qabul qilinayotgan signallar:</span>
                          <span className="spec-value meta-badges-group">
                            <span className="tag-badge">Messenger Chat</span>
                            <span className="tag-badge">Lead Ads Reklama Arizalari</span>
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Sinxronizatsiya:</span>
                          <span className="spec-value">
                            Meta Graph API v21.0 (Avtomatik 24/7)
                          </span>
                        </div>
                      </>
                    )}

                    {singleChannelItem.id === 'telegram' && (
                      <>
                        <div className="profile-spec-item">
                          <span className="spec-label">Telegram Bot:</span>
                          <strong className="spec-value tg-highlight">
                            @{singleChannelItem.config?.bot_username || 'OdimBot'}
                          </strong>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Ulangan Kanal / Guruh:</span>
                          <span className="spec-value">
                            {singleChannelItem.config?.channel_title || singleChannelItem.config?.channel_username || 'Asosiy Kanal'}
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Admin Huquqi:</span>
                          <span className="spec-value">
                            ✅ Tasdiqlangan (Post & Read messages)
                          </span>
                        </div>
                      </>
                    )}

                    {singleChannelItem.id === 'whatsapp' && (
                      <>
                        <div className="profile-spec-item">
                          <span className="spec-label">Telefon Raqam:</span>
                          <strong className="spec-value wa-highlight">
                            {singleChannelItem.config?.phone_number || '+998 90 123 45 67'}
                          </strong>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">Biznes Nomi:</span>
                          <span className="spec-value">
                            {singleChannelItem.config?.business_name || 'Odim Business'}
                          </span>
                        </div>
                        <div className="profile-spec-item">
                          <span className="spec-label">API Turi:</span>
                          <span className="spec-value">
                            Meta WhatsApp Cloud API
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Panel 2: CRM Automation Rules & Testing */}
                <div className="detail-panel-card">
                  <div className="panel-title-row">
                    <RiRocketLine size={20} color="#10b981" />
                    <h4>Avtomatlashtirish & Savdo (Kanban)</h4>
                  </div>
                  <p className="panel-sub">Har bir kiruvchi xabardan avto-lid ochish va sinxronlash parametrlari.</p>

                  <div className="automation-checks-list">
                    <label className="automation-check-item">
                      <input type="checkbox" checked={singleChannelItem.config?.auto_lead !== false} readOnly />
                      <div>
                        <strong>Avto-Bitim Generatsiyasi Yoqilgan</strong>
                        <p>Yangi mijoz murojaati to'g'ridan-to'g'ri Savdo (Kanban) '#1-bosqich (Lid keldi)'ga qo'shiladi.</p>
                      </div>
                    </label>

                    <label className="automation-check-item">
                      <input type="checkbox" checked={singleChannelItem.config?.sync_messages !== false} readOnly />
                      <div>
                        <strong>Yagona Inbox Bilan 2 Tomonlama Sinxronlash</strong>
                        <p>Xabarlar real-vaqtda barcha operatorlar uchun umumiy chat markazida ko'rinadi.</p>
                      </div>
                    </label>
                  </div>

                  <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      type="button"
                      className="odim-btn odim-btn-primary glow"
                      onClick={() => handleQuickSimulateChannel(singleChannelItem.id, singleChannelItem.name)}
                    >
                      <RiChat1Line size={17} />
                      <span>{singleChannelItem.name}dan Yagona Inboxga Xabar Sinash (Test DM)</span>
                    </button>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="button" className="odim-btn odim-btn-secondary" onClick={() => setSimulatorOpen(true)} style={{ flex: 1 }}>
                        <RiRocketLine size={16} />
                        <span>Parametrlarni O'zgartirib Sinash</span>
                      </button>
                      <a href="/chat/dashboard" className="odim-btn odim-btn-ghost" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span>Yagona Inbox</span>
                        <RiExternalLinkLine size={14} />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Optional Developer Advanced Webhook Drawer (Collapsed by default) */}
              <details className="developer-tech-drawer">
                <summary className="developer-tech-summary">
                  <RiServerLine size={16} />
                  <span>Ishlab chiquvchilar uchun texnik ma'lumotlar (Webhook & Token parametrlari)</span>
                </summary>
                <div className="developer-tech-content">
                  <p className="developer-tech-desc">
                    Oddiy foydalanuvchilar ushbu maydonlarni to'ldirishi shart emas. Tizim Meta Graph API orqali avtomatik ishlaydi. Agar siz server webhook URL yoki xavfsizlik tokenini tekshirmoqchi bo'lsangiz:
                  </p>
                  <div className="endpoint-field-block">
                    <label>Webhook URL (Callback Endpoint):</label>
                    <div className="code-copy-row">
                      <code>{singleChannelItem.config?.webhook_url || `https://api.crm.odim.uz/webhooks/${singleChannelItem.id}`}</code>
                      <button
                        type="button"
                        className="copy-chip-btn"
                        onClick={() => copyToClipboard(singleChannelItem.config?.webhook_url || `https://api.crm.odim.uz/webhooks/${singleChannelItem.id}`, 'wh_url')}
                      >
                        {copiedKey === 'wh_url' ? <RiCheckLine size={14} color="#10B981" /> : <RiFileCopyLine size={14} />}
                        <span>{copiedKey === 'wh_url' ? "Nusxalandi" : "Nusxa"}</span>
                      </button>
                    </div>
                  </div>
                  {singleChannelItem.config?.verify_token && (
                    <div className="endpoint-field-block" style={{ marginTop: '10px' }}>
                      <label>Verify Token (Meta Verify Token):</label>
                      <div className="code-copy-row">
                        <code>{singleChannelItem.config.verify_token}</code>
                        <button
                          type="button"
                          className="copy-chip-btn"
                          onClick={() => copyToClipboard(singleChannelItem.config.verify_token, 'wh_token')}
                        >
                          {copiedKey === 'wh_token' ? <RiCheckLine size={14} color="#10B981" /> : <RiFileCopyLine size={14} />}
                          <span>{copiedKey === 'wh_token' ? "Nusxalandi" : "Nusxa"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </details>
            </>
          )}
        </div>
      );
    })()
      )}

      {/* 4. OPTIONAL FLOW BLUEPRINT ACCORDION */}
      <div className="odim-flow-accordion-card">
        <button
          type="button"
          className="flow-accordion-header"
          onClick={() => setShowFlowGuide(!showFlowGuide)}
        >
          <div className="flow-accordion-title">
            <RiInformationLine size={18} color="#2563eb" />
            <span>Integratsiyalar qanday ishlaydi? (CRM ma'lumotlar oqimi)</span>
          </div>
          <span className="flow-accordion-badge">
            {showFlowGuide ? "Yashirish ▲" : "Ko'rsatish ▼"}
          </span>
        </button>

        {showFlowGuide && (
          <div className="odim-flow-blueprint">
            <div className="flow-cards-line">
              <div className="flow-card-node">
                <div className="node-num">1</div>
                <h4>Mijoz Murojaati</h4>
                <p>Mijoz Telegram, Instagram Direct, WhatsApp yoki Facebook orqali xabar yozadi yoki forma to'ldiradi.</p>
              </div>

              <div className="node-arrow">➔</div>

              <div className="flow-card-node">
                <div className="node-num">2</div>
                <h4>Idempotent Webhook</h4>
                <p>External MID orqali takrorlanishdan himoyalangan 24/7 tezkor xabar qabul qilish gatewayi.</p>
              </div>

              <div className="node-arrow">➔</div>

              <div className="flow-card-node">
                <div className="node-num">3</div>
                <h4>Avto-Bitim (Kanban)</h4>
                <p>Mijoz profili ochilib, Savdo (Kanban) doskasining '#1-bosqich (Lid keldi)' ustuniga avtomatik joylanadi.</p>
              </div>

              <div className="node-arrow">➔</div>

              <div className="flow-card-node">
                <div className="node-num">4</div>
                <h4>Yagona Inbox</h4>
                <p>Operatorlar va menejerlar yagona professional chat oynasida darhol mijozga javob qaytaradi.</p>
              </div>
            </div>
          </div>
        )}
      </div>


      {/* ========================================================================= */}
      {/* 5. TELEGRAM 3-STEP WIZARD MODAL                                           */}
      {/* ========================================================================= */}
      {telegramWizardOpen && (
        <TelegramWizardModal
          onSuccess={(channelTitle, botUsername) => {
            setTelegramWizardOpen(false);
            showToast(`Telegram (${botUsername}) muvaffaqiyatli ulandi!`, 'success');
            loadData();
          }}
          onClose={() => setTelegramWizardOpen(false)}
        />
      )}

      {/* ========================================================================= */}
      {/* 5.1 WHATSAPP WIZARD MODAL (QR WEB & CLOUD API)                            */}
      {/* ========================================================================= */}
      {whatsAppWizardOpen && (
        <WhatsAppWizardModal
          initialConfig={integrations.find(i => i.id === 'whatsapp')?.config}
          onSuccess={(phone, method) => {
            setWhatsAppWizardOpen(false);
            showToast(`WhatsApp (${phone}) ${method} orqali muvaffaqiyatli ulandi!`, 'success');
            loadData();
          }}
          onClose={() => setWhatsAppWizardOpen(false)}
        />
      )}

      {/* ========================================================================= */}
      {/* 6. UNIVERSAL MULTI-CHANNEL SETUP GUIDE MODAL                              */}
      {/* ========================================================================= */}
      {setupGuideOpen && (
        <SetupGuideModal
          initialChannel={guideChannel}
          onClose={() => setSetupGuideOpen(false)}
          onOpenConnect={(channel) => {
            if (channel === 'telegram') openTelegramWizard();
            else if (channel === 'whatsapp') setWhatsAppWizardOpen(true);
            else if (channel === 'instagram') handleLaunchMetaOAuth('instagram');
            else if (channel === 'facebook') handleLaunchMetaOAuth('facebook');
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* 7. SAFE DISCONNECT CONFIRMATION MODAL                                    */}
      {/* ========================================================================= */}
      {disconnectModalItem && (
        <div className="odim-modal-backdrop" onClick={() => setDisconnectModalItem(null)}>
          <div className="odim-modal-window disconnect-window" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-brand-lead danger">
                <RiAlertLine size={24} />
              </div>
              <div className="modal-title-text">
                <h3>Xavfsiz Uzish: {disconnectModalItem.name}</h3>
                <p>Integratsiyani to'xtatish va xavfsiz holatga o'tkazish</p>
              </div>
              <button
                type="button"
                className="modal-close-trigger"
                onClick={() => setDisconnectModalItem(null)}
              >
                <RiCloseLine size={20} />
              </button>
            </div>

            <div className="modal-scroll-body">
              <div className="safe-shield-banner">
                <RiShieldCheckLine size={28} className="shield-icon" />
                <div>
                  <strong>Tarixiy Ma'lumotlar 100% Saqlanadi!</strong>
                  <p>
                    Ushbu kanal uzilganda Odim CRM dagi mavjud <strong>mijozlar ro'yxati, yozishmalar tarixi va bitimlar o'chirilmaydi</strong>.
                    Faqatgina yangi kiruvchi xabarlar qabul qilinishi vaqtincha to'xtatiladi.
                  </p>
                </div>
              </div>

              <p className="disconnect-prompt-text">
                Haqiqatan ham <strong>{disconnectModalItem.name}</strong> integratsiyasini uzmoqchimisiz?
              </p>
            </div>

            <div className="modal-footer-bar">
              <button
                type="button"
                className="odim-btn odim-btn-secondary"
                onClick={() => setDisconnectModalItem(null)}
              >
                Bekor qilish
              </button>
              <button
                type="button"
                className="odim-btn odim-btn-danger"
                disabled={isDisconnecting}
                onClick={executeSafeDisconnect}
              >
                {isDisconnecting ? 'Uzilmoqda...' : "Ha, Xavfsiz Uzish"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. OMNICHANNEL INBOUND LEAD SIMULATOR MODAL                               */}
      {/* ========================================================================= */}
      {simulatorOpen && (
        <div className="odim-modal-backdrop" onClick={() => setSimulatorOpen(false)}>
          <div className="odim-modal-window sim-window" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-brand-lead emerald">
                <RiRocketLine size={24} />
              </div>
              <div className="modal-title-text">
                <h3>Omnichannel Lid Generatsiyasi Simulyatori</h3>
                <p>Mijoz xabar yuborganda CRM ga avto-lid tushishini jonli sinab ko'ring</p>
              </div>
              <button
                type="button"
                className="modal-close-trigger"
                onClick={() => setSimulatorOpen(false)}
              >
                <RiCloseLine size={20} />
              </button>
            </div>

            <div className="modal-scroll-body">
              <div className="sim-channel-chips-row">
                <button
                  type="button"
                  className={`sim-chip-btn ${simChannel === 'telegram' ? 'active telegram' : ''}`}
                  onClick={() => setSimChannel('telegram')}
                >
                  <RiTelegramLine size={18} />
                  <span>Telegram</span>
                </button>
                <button
                  type="button"
                  className={`sim-chip-btn ${simChannel === 'instagram' ? 'active instagram' : ''}`}
                  onClick={() => setSimChannel('instagram')}
                >
                  <RiInstagramLine size={18} />
                  <span>Instagram</span>
                </button>
                <button
                  type="button"
                  className={`sim-chip-btn ${simChannel === 'whatsapp' ? 'active whatsapp' : ''}`}
                  onClick={() => setSimChannel('whatsapp')}
                >
                  <RiWhatsappLine size={18} />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  className={`sim-chip-btn ${simChannel === 'facebook' ? 'active facebook' : ''}`}
                  onClick={() => setSimChannel('facebook')}
                >
                  <RiFacebookCircleLine size={18} />
                  <span>Facebook</span>
                </button>
              </div>

              <div className="sim-form-grid">
                <div className="field-group">
                  <label className="field-label">Mijoz Ism-Familiyasi:</label>
                  <input
                    type="text"
                    className="odim-input"
                    value={simSenderName}
                    onChange={(e) => setSimSenderName(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Telefon Raqami:</label>
                  <input
                    type="text"
                    className="odim-input"
                    value={simPhone}
                    onChange={(e) => setSimPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-group" style={{ marginTop: '12px' }}>
                <label className="field-label">Mijoz Murojaat Matni:</label>
                <textarea
                  className="odim-textarea"
                  rows={3}
                  value={simMessageText}
                  onChange={(e) => setSimMessageText(e.target.value)}
                />
              </div>

              {simSuccessResult && (
                <div className="sim-success-receipt">
                  <RiCheckboxCircleLine size={24} color="#10B981" />
                  <div>
                    <strong>{simSuccessResult.message}</strong>
                    <p>Yaratilgan Bitim ID: <code>{simSuccessResult.deal?.id}</code> | Bosqich: <code>#1-bosqich (Lid keldi)</code></p>
                    <div style={{ marginTop: '6px' }}>
                      <a href="/" className="sim-kanban-link">
                        Bitimlar (Kanban) doskasiga o'tish ➔
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer-bar">
              <button
                type="button"
                className="odim-btn odim-btn-secondary"
                onClick={() => setSimulatorOpen(false)}
              >
                Yopish
              </button>
              <button
                type="button"
                className="odim-btn odim-btn-primary"
                disabled={simSubmitting}
                onClick={handleRunSimulator}
              >
                {simSubmitting ? (
                  <>
                    <RiRefreshLine size={16} className="integ-spin" />
                    <span>Yuborilmoqda...</span>
                  </>
                ) : (
                  <>
                    <RiRocketLine size={16} />
                    <span>Lid Simulyatsiyasini Yuborish</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. GENERAL SETTINGS MODAL (WHATSAPP, FACEBOOK, INSTAGRAM)                */}
      {/* ========================================================================= */}
      {modalItem && (
        <div className="odim-modal-backdrop" onClick={closeConfigModal}>
          <div className="odim-modal-window config-window" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className={`modal-brand-lead ${getProviderInfo(modalItem.provider).brandClass}`}>
                {(() => {
                  const Icon = getProviderInfo(modalItem.provider).icon;
                  return <Icon size={24} />;
                })()}
              </div>
              <div className="modal-title-text">
                <h3>{modalItem.name} Sozlamalari</h3>
                <p>Kanal ulanish parametrlari va avtomatlashtirish qoidalari</p>
              </div>
              <button
                type="button"
                className="modal-close-trigger"
                onClick={closeConfigModal}
              >
                <RiCloseLine size={20} />
              </button>
            </div>

            <div className="modal-scroll-body">
              {/* WhatsApp Form */}
              {modalItem.id === 'whatsapp' && (
                <>
                  <div className="sim-form-grid">
                    <div className="field-group">
                      <label className="field-label">Phone Number ID:</label>
                      <input
                        type="text"
                        className="odim-input"
                        placeholder="104928174829102"
                        value={formConfig.phone_number_id || ''}
                        onChange={(e) => setFormConfig({ ...formConfig, phone_number_id: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">WABA ID (Business Account):</label>
                      <input
                        type="text"
                        className="odim-input"
                        placeholder="982348571029384"
                        value={formConfig.waba_id || ''}
                        onChange={(e) => setFormConfig({ ...formConfig, waba_id: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="field-group" style={{ marginTop: '12px' }}>
                    <label className="field-label">Permanent Access Token:</label>
                    <div className="input-with-icon">
                      <input
                        type={showSecret ? 'text' : 'password'}
                        className="odim-input"
                        placeholder="EAAG..."
                        value={formConfig.access_token || ''}
                        onChange={(e) => setFormConfig({ ...formConfig, access_token: e.target.value })}
                      />
                      <button
                        type="button"
                        className="input-eye-btn"
                        onClick={() => setShowSecret(!showSecret)}
                      >
                        {showSecret ? <RiEyeOffLine size={17} /> : <RiEyeLine size={17} />}
                      </button>
                    </div>
                  </div>

                  <div className="endpoint-field-block" style={{ marginTop: '14px' }}>
                    <label>WhatsApp Cloud Webhook URL:</label>
                    <div className="code-copy-row">
                      <code>{formConfig.webhook_url || 'https://coupled-musical-taste-zoloft.trycloudflare.com/api/whatsapp/webhook'}</code>
                    </div>
                  </div>
                </>
              )}

              {/* Facebook Form */}
              {modalItem.id === 'facebook' && (
                <>
                  <div className="sim-form-grid">
                    <div className="field-group">
                      <label className="field-label">Facebook Sahifa Nomi:</label>
                      <input
                        type="text"
                        className="odim-input"
                        placeholder="Odim Technologies"
                        value={formConfig.page_name || ''}
                        onChange={(e) => setFormConfig({ ...formConfig, page_name: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Facebook Page ID:</label>
                      <input
                        type="text"
                        className="odim-input"
                        placeholder="104928174829102"
                        value={formConfig.page_id || ''}
                        onChange={(e) => setFormConfig({ ...formConfig, page_id: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="checkboxes-vertical" style={{ marginTop: '14px' }}>
                    <label className="checkbox-line">
                      <input
                        type="checkbox"
                        checked={formConfig.lead_ads_sync !== false}
                        onChange={(e) => setFormConfig({ ...formConfig, lead_ads_sync: e.target.checked })}
                      />
                      <span>Facebook Lead Ads (reklama formasi) arizalarini avtomatik import qilish</span>
                    </label>

                    <label className="checkbox-line">
                      <input
                        type="checkbox"
                        checked={formConfig.sync_messenger !== false}
                        onChange={(e) => setFormConfig({ ...formConfig, sync_messenger: e.target.checked })}
                      />
                      <span>Facebook Messenger yozishmalarini 'Yagona Inbox'ga sinxronlash</span>
                    </label>
                  </div>
                </>
              )}

              {/* Instagram Form */}
              {modalItem.id === 'instagram' && (
                <>
                  <div className="sim-form-grid">
                    <div className="field-group">
                      <label className="field-label">Instagram Username:</label>
                      <input
                        type="text"
                        className="odim-input"
                        value={formConfig.account_username || '@odim.uz'}
                        onChange={(e) => setFormConfig({ ...formConfig, account_username: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Instagram Account ID:</label>
                      <input
                        type="text"
                        className="odim-input"
                        value={formConfig.account_id || '17841400234567890'}
                        onChange={(e) => setFormConfig({ ...formConfig, account_id: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="checkboxes-vertical" style={{ marginTop: '14px' }}>
                    <label className="checkbox-line">
                      <input
                        type="checkbox"
                        checked={formConfig.sync_dms !== false}
                        onChange={(e) => setFormConfig({ ...formConfig, sync_dms: e.target.checked })}
                      />
                      <span>Direct shaxsiy yozishmalarni Yagona Inboxga qabul qilish</span>
                    </label>
                    <label className="checkbox-line">
                      <input
                        type="checkbox"
                        checked={formConfig.sync_comments !== false}
                        onChange={(e) => setFormConfig({ ...formConfig, sync_comments: e.target.checked })}
                      />
                      <span>Post izohlaridagi narx so'rovlaridan avtomatik Bitim ochish</span>
                    </label>
                  </div>
                </>
              )}

              {/* Live Test Feedback inside modal */}
              {testResult && (
                <div className={`modal-test-banner ${testResult.ok ? 'test-pass' : 'test-fail'}`}>
                  {testResult.ok ? <RiCheckboxCircleLine size={20} /> : <RiErrorWarningLine size={20} />}
                  <div>
                    <strong>{testResult.ok ? "Aloqa tasdiqlandi!" : "Ulanish xatosi!"}</strong>
                    <p>{testResult.message}</p>
                    {testResult.latencyMs !== undefined && (
                      <span className="latency-pill">Kechikish: {testResult.latencyMs} ms</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer-bar">
              <button
                type="button"
                className="odim-btn odim-btn-secondary"
                disabled={testingId === modalItem.id}
                onClick={() => handleTestPing(modalItem.id)}
              >
                <RiPulseLine size={16} className={testingId === modalItem.id ? 'integ-spin' : ''} />
                <span>{testingId === modalItem.id ? "Tekshirilmoqda..." : "Ulanishni tekshirish"}</span>
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="odim-btn odim-btn-secondary"
                  onClick={closeConfigModal}
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  className="odim-btn odim-btn-primary"
                  disabled={isSaving}
                  onClick={handleSaveModal}
                >
                  <RiCheckLine size={18} />
                  <span>{isSaving ? "Saqlanmoqda..." : "Saqlash"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Universal Meta Account Selector Modal (Popup Flow) */}
      {metaSelectorOpen && metaSessionId && (
        <MetaAccountSelectorModal
          sessionId={metaSessionId}
          targetPlatform={metaTargetPlatform}
          onSuccess={handleMetaAccountSuccess}
          onClose={() => { setMetaSelectorOpen(false); setMetaSessionId(null); }}
        />
      )}

      {/* Reset All Integrations Modal */}
      {resetModalOpen && (
        <div className="odim-modal-backdrop" onClick={() => setResetModalOpen(false)}>
          <div className="odim-modal-window disconnect-window" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-brand-lead danger">
                <RiAlertLine size={24} />
              </div>
              <div className="modal-title-text">
                <h3>Boshlang'ich holatga tozalash</h3>
                <p>Barcha integratsiyalarni qayta boshlang'ich holatga keltirish</p>
              </div>
              <button
                type="button"
                className="modal-close-trigger"
                onClick={() => setResetModalOpen(false)}
              >
                <RiCloseLine size={20} />
              </button>
            </div>

            <div className="modal-scroll-body">
              <div className="safe-shield-banner">
                <RiShieldCheckLine size={28} className="shield-icon" />
                <div>
                  <strong>Mijozlar va bitimlar o'chirilmaydi!</strong>
                  <p>
                    Ushbu amal barcha ulangan botlar, sahifalar va tokenlarni uzib, integratsiya sozlamalarini boshlang'ich bo'sh holatga keltiradi. CRM dagi mijozlar va bitimlar to'liq saqlanadi.
                  </p>
                </div>
              </div>

              <p className="disconnect-prompt-text">
                Haqiqatan ham barcha integratsiyalarni tozalab, boshlang'ich holatga keltirmoqchimisiz?
              </p>
            </div>

            <div className="modal-footer-bar">
              <button
                type="button"
                className="odim-btn odim-btn-secondary"
                onClick={() => setResetModalOpen(false)}
                disabled={isResetting}
              >
                Bekor qilish
              </button>
              <button
                type="button"
                className="odim-btn odim-btn-danger"
                disabled={isResetting}
                onClick={handleResetAll}
              >
                {isResetting ? 'Tozalanmoqda...' : 'Ha, Barchasini Tozalash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

