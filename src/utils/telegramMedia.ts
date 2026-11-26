export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: { char: string; keywords: string }[];
}

export const TELEGRAM_EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Emotsiyalar',
    icon: '😊',
    emojis: [
      { char: '😀', keywords: 'kulgi tabassum happy smile' },
      { char: '😄', keywords: 'xursand laugh grin' },
      { char: '😁', keywords: 'tabassum beam' },
      { char: '😂', keywords: 'kulgu lol tears joy' },
      { char: '🤣', keywords: 'kulgu rofl' },
      { char: '😊', keywords: 'tabassum blush' },
      { char: '😇', keywords: 'farishta angel' },
      { char: '🙂', keywords: 'yengil tabassum' },
      { char: '😉', keywords: 'koz qisish wink' },
      { char: '😍', keywords: 'sevgi yurak heart eyes' },
      { char: '🥰', keywords: 'mehribon love hearts' },
      { char: '😘', keywords: 'opich kiss' },
      { char: '😎', keywords: 'zor kozoynak cool' },
      { char: '🤩', keywords: 'yulduz ajoyib wow' },
      { char: '🥳', keywords: 'bayram party tabrik' },
      { char: '🤔', keywords: 'oylanish think' },
      { char: '🤨', keywords: 'shubha eyebrow' },
      { char: '😐', keywords: 'betaraf neutral' },
      { char: '🙄', keywords: 'koz aylantirish eye roll' },
      { char: '😮', keywords: 'hayrat wow' },
      { char: '🤯', keywords: 'portlash mind blown' },
      { char: '😴', keywords: 'uyqu sleep' },
      { char: '😢', keywords: 'yiglash sad' },
      { char: '😭', keywords: 'qattiq yiglash cry' },
      { char: '😤', keywords: 'jahldor huff' },
      { char: '😡', keywords: 'jahl angry' },
      { char: '🙏', keywords: 'rahmat iltimos please thanks' },
      { char: '🤗', keywords: 'quchoq hug' },
      { char: '🫡', keywords: 'xop chest salute' },
      { char: '🤫', keywords: 'jim shh' },
    ],
  },
  {
    id: 'gestures',
    label: "Qo'llar",
    icon: '👍',
    emojis: [
      { char: '👍', keywords: 'zor klass ok like' },
      { char: '👎', keywords: 'yomon dislike' },
      { char: '👌', keywords: 'ajoyib ok perfect' },
      { char: '✌️', keywords: 'galaba peace victory' },
      { char: '🤞', keywords: 'omad fingers crossed' },
      { char: '🤝', keywords: 'kelishuv hamkorlik handshake' },
      { char: '👏', keywords: 'qarsak clap bravo' },
      { char: '🙌', keywords: 'ofarin hurray' },
      { char: '💪', keywords: 'kuch strong muscle' },
      { char: '🫶', keywords: 'yurak qol heart hands' },
      { char: '👋', keywords: 'salom xayr wave' },
      { char: '🤙', keywords: 'qongiroq call me' },
      { char: '👆', keywords: 'tepa up' },
      { char: '👇', keywords: 'past down' },
      { char: '👉', keywords: 'ong right' },
      { char: '👈', keywords: 'chap left' },
      { char: '✍️', keywords: 'yozish write' },
      { char: '👀', keywords: 'qarash eyes' },
    ],
  },
  {
    id: 'hearts',
    label: 'Belgilar',
    icon: '❤️',
    emojis: [
      { char: '❤️', keywords: 'qizil yurak love heart' },
      { char: '🧡', keywords: 'yurak orange' },
      { char: '💛', keywords: 'sariq yurak yellow' },
      { char: '💚', keywords: 'yashil yurak green' },
      { char: '💙', keywords: 'kok yurak blue' },
      { char: '💜', keywords: 'binafsha yurak purple' },
      { char: '🖤', keywords: 'qora yurak black' },
      { char: '🤍', keywords: 'oq yurak white' },
      { char: '🔥', keywords: 'olov fire hot' },
      { char: '✨', keywords: 'yulduzcha sparkles' },
      { char: '⭐', keywords: 'yulduz star' },
      { char: '💯', keywords: 'yuz foiz 100' },
      { char: '✅', keywords: 'tayyor ha check' },
      { char: '❌', keywords: 'yoq xato cross' },
      { char: '⚡', keywords: 'chaqmoq tezkor bolt' },
      { char: '🎉', keywords: 'tabrik bayram party' },
      { char: '🎊', keywords: 'konfetti celebrate' },
      { char: '🏆', keywords: 'kubok galaba trophy' },
    ],
  },
  {
    id: 'work',
    label: 'Ish & Savdo',
    icon: '💼',
    emojis: [
      { char: '💼', keywords: 'ish biznes work' },
      { char: '📊', keywords: 'statistika chart' },
      { char: '📈', keywords: 'osish savdo growth' },
      { char: '💰', keywords: 'pul money cash' },
      { char: '💵', keywords: 'dollar pul' },
      { char: '💳', keywords: 'karta tolov card' },
      { char: '📱', keywords: 'telefon phone' },
      { char: '💻', keywords: 'noutbuk kompyuter laptop' },
      { char: '📞', keywords: 'qongiroq call' },
      { char: '📧', keywords: 'email xat' },
      { char: '📅', keywords: 'kalendar sana date' },
      { char: '⏰', keywords: 'soat vaqt alarm' },
      { char: '📌', keywords: 'qadash pin' },
      { char: '📝', keywords: 'eslatma yozuv memo' },
      { char: '📦', keywords: 'ombor mahsulot box' },
      { char: '🚗', keywords: 'avto mashina car' },
      { char: '🚀', keywords: 'raketa tez rocket' },
      { char: '☕', keywords: 'kofe coffee' },
    ],
  },
];

export interface TelegramGifItem {
  id: string;
  title: string;
  keywords: string;
  url: string;
}

function makeAnimatedReactionGif(
  bgStart: string,
  bgEnd: string,
  emoji: string,
  label: string,
  anim: 'bounce' | 'pulse' | 'shake' | 'spin' | 'float'
): string {
  const animTag =
    anim === 'bounce'
      ? `<animateTransform attributeName="transform" type="translate" values="0,3; 0,-7; 0,3" dur="0.9s" repeatCount="indefinite" />`
      : anim === 'pulse'
        ? `<animateTransform attributeName="transform" type="scale" values="1; 1.2; 1" additive="sum" dur="1s" repeatCount="indefinite" />`
        : anim === 'shake'
          ? `<animateTransform attributeName="transform" type="rotate" values="-8 0 0; 8 0 0; -8 0 0" dur="0.7s" repeatCount="indefinite" />`
          : anim === 'spin'
            ? `<animateTransform attributeName="transform" type="rotate" from="0 0 0" to="360 0 0" dur="3.4s" repeatCount="indefinite" />`
            : `<animateTransform attributeName="transform" type="translate" values="-3,2; 3,-4; -3,2" dur="1.4s" repeatCount="indefinite" />`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="150" viewBox="0 0 220 150">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}" />
        <stop offset="100%" stop-color="${bgEnd}" />
      </linearGradient>
    </defs>
    <rect width="220" height="150" rx="18" fill="url(#g)" />
    <circle cx="182" cy="28" r="26" fill="rgba(255,255,255,0.12)" />
    <circle cx="32" cy="128" r="32" fill="rgba(255,255,255,0.09)" />
    <g transform="translate(110,68)">
      <g>
        ${animTag}
        <text x="0" y="14" text-anchor="middle" font-size="54" font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif">${emoji}</text>
      </g>
    </g>
    <rect x="52" y="114" width="116" height="22" rx="11" fill="rgba(0,0,0,0.28)" />
    <text x="110" y="129" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="700" font-family="system-ui, -apple-system, sans-serif">${label}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const TELEGRAM_GIF_PACK: TelegramGifItem[] = [
  { id: 'gif-like', title: "Zo'r!", keywords: 'zor klass like thumbs up ok', url: makeAnimatedReactionGif('#2563eb', '#1d4ed8', '👍', "ZO'R!", 'bounce') },
  { id: 'gif-fire', title: 'Olov!', keywords: 'olov fire hot gap yoq', url: makeAnimatedReactionGif('#ea580c', '#dc2626', '🔥', 'OLOV!', 'pulse') },
  { id: 'gif-love', title: 'Rahmat!', keywords: 'yurak sevgi rahmat love heart', url: makeAnimatedReactionGif('#e11d48', '#be123c', '❤️', 'RAHMAT!', 'pulse') },
  { id: 'gif-laugh', title: 'Haha!', keywords: 'kulgu haha lol laugh', url: makeAnimatedReactionGif('#f59e0b', '#d97706', '😂', 'HAHAHA!', 'shake') },
  { id: 'gif-party', title: 'Tabriklayman!', keywords: 'bayram tabrik party celebrate', url: makeAnimatedReactionGif('#7c3aed', '#4f46e5', '🥳', 'TABRIKLAR!', 'bounce') },
  { id: 'gif-clap', title: 'Ofarin!', keywords: 'qarsak ofarin bravo clap', url: makeAnimatedReactionGif('#059669', '#047857', '👏', 'OFARIN!', 'pulse') },
  { id: 'gif-rocket', title: 'Kettik!', keywords: 'raketa tez boshladik rocket go', url: makeAnimatedReactionGif('#0284c7', '#1e40af', '🚀', 'KETTIK!', 'float') },
  { id: 'gif-100', title: '100% Aniq!', keywords: 'yuz foiz aniq 100 ok', url: makeAnimatedReactionGif('#dc2626', '#991b1b', '💯', '100% ANIQ!', 'pulse') },
  { id: 'gif-deal', title: 'Kelishdik!', keywords: 'kelishuv hamkorlik deal handshake', url: makeAnimatedReactionGif('#0f766e', '#115e59', '🤝', 'KELISHDIK!', 'shake') },
  { id: 'gif-cool', title: 'Gap yoq!', keywords: 'cool zor gap yoq shades', url: makeAnimatedReactionGif('#1e293b', '#0f172a', '😎', "GAP YO'Q!", 'float') },
  { id: 'gif-think', title: 'Oylab koraylik', keywords: 'oylanish think hmm', url: makeAnimatedReactionGif('#6366f1', '#4338ca', '🤔', "O'YLAYLIK...", 'shake') },
  { id: 'gif-money', title: 'Sotuv!', keywords: 'pul savdo daromad money cash', url: makeAnimatedReactionGif('#16a34a', '#15803d', '💰', 'SOTUV!', 'bounce') },
  { id: 'gif-done', title: 'Bajarildi!', keywords: 'tayyor bajarildi done check', url: makeAnimatedReactionGif('#22c55e', '#16a34a', '✅', 'BAJARILDI!', 'pulse') },
  { id: 'gif-star', title: 'Super!', keywords: 'yulduz super ajoyib star', url: makeAnimatedReactionGif('#9333ea', '#6b21a8', '🤩', 'SUPER!', 'spin') },
  { id: 'gif-coffee', title: 'Tanaffus', keywords: 'kofe dam tanaffus coffee break', url: makeAnimatedReactionGif('#78350f', '#451a03', '☕', 'TANAFFUS', 'float') },
  { id: 'gif-salute', title: 'Xop boladi!', keywords: 'xop tushunarli ok salute', url: makeAnimatedReactionGif('#0369a1', '#075985', '🫡', "XO'P BO'LADI!", 'bounce') },
];

const RECENT_EMOJIS_KEY = 'odim_recent_emojis_v1';

export function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_EMOJIS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return ['👍', '❤️', '😂', '🔥', '✅', '🙏', '🤝', '🎉', '😎', '💯', '🚀', '💼'];
}

export function saveRecentEmoji(emoji: string): string[] {
  const prev = loadRecentEmojis().filter(e => e !== emoji);
  const next = [emoji, ...prev].slice(0, 18);
  try {
    localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
