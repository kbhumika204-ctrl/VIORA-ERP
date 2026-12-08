import * as React from 'react';

export function TopRightWaveBackdrop() {
  return (
    <svg
      viewBox="0 0 640 220"
      className="pointer-events-none absolute top-0 right-0 z-0 h-44 w-[520px] max-w-full select-none sm:h-52 sm:w-[640px]"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="erpWaveSage" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#9CC63B" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#1B6B4F" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="erpWaveGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F4D77A" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#D9A521" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path
        d="M150,0 C215,58 175,148 265,166 C355,184 425,118 520,126 C575,131 612,155 640,175 L640,0 Z"
        fill="url(#erpWaveGold)"
      />
      <path
        d="M210,0 C255,64 218,128 310,138 C400,148 455,88 548,96 C592,100 620,118 640,132 L640,0 Z"
        fill="url(#erpWaveSage)"
      />
    </svg>
  );
}

export function ClayGradCapIcon({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="capTopForest" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DCE7E0" />
        </linearGradient>
        <linearGradient id="capBandGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#F4D77A" />
          <stop offset="100%" stopColor="#D9A521" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="64" rx="22" ry="6" fill="rgba(7, 26, 20, 0.35)" />
      <path d="M22 36 L58 36 L54 55 C44 61 36 61 26 55 Z" fill="#1B6B4F" />
      <path d="M8 31 L40 16 L72 31 L40 46 Z" fill="url(#capTopForest)" />
      <path d="M14 31 L40 19 L66 31 L40 42 Z" fill="rgba(15, 59, 46, 0.08)" />
      <circle cx="40" cy="30" r="3" fill="#D9A521" />
      <path d="M58 36 L58 53" stroke="url(#capBandGold)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="58" cy="55" r="4" fill="#D9A521" />
    </svg>
  );
}

export function ClayStudentsGroupIcon({
  className = 'h-14 w-16',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 96 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="clayStudentMain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1B6B4F" />
          <stop offset="100%" stopColor="#0F3B2E" />
        </linearGradient>
        <linearGradient id="clayStudentSide" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3F9A5C" />
          <stop offset="100%" stopColor="#14513D" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="34" r="10" fill="url(#clayStudentSide)" />
      <path d="M9 63 C9 50 39 50 39 63 Z" fill="url(#clayStudentSide)" />
      <circle cx="72" cy="34" r="10" fill="url(#clayStudentSide)" />
      <path d="M57 63 C57 50 87 50 87 63 Z" fill="url(#clayStudentSide)" />
      <circle cx="48" cy="27" r="13" fill="url(#clayStudentMain)" />
      <path d="M28 65 C28 47 68 47 68 65 Z" fill="url(#clayStudentMain)" />
      <circle cx="43" cy="22" r="3.5" fill="rgba(255,255,255,0.28)" />
    </svg>
  );
}

export function ClayDiplomaCapIcon({
  className = 'h-14 w-16',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 96 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="capForestDark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1B6B4F" />
          <stop offset="100%" stopColor="#0F3B2E" />
        </linearGradient>
        <linearGradient id="scrollCream" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F4D77A" />
        </linearGradient>
      </defs>
      <path d="M28 32 L66 32 L62 46 C50 51 44 51 32 46 Z" fill="#14513D" />
      <path d="M12 27 L47 11 L82 27 L47 43 Z" fill="url(#capForestDark)" />
      <path d="M68 33 L68 48" stroke="#D9A521" strokeWidth="3" strokeLinecap="round" />
      <circle cx="68" cy="50" r="3.5" fill="#D9A521" />
      <rect x="20" y="53" width="54" height="14" rx="7" fill="url(#scrollCream)" />
      <ellipse cx="22" cy="60" rx="4" ry="7" fill="#D9A521" />
      <rect x="43" y="52" width="8" height="16" rx="3" fill="#0F3B2E" />
    </svg>
  );
}

export function ClayWalletCoinsIcon({
  className = 'h-14 w-16',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 96 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="walletForestBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1B6B4F" />
          <stop offset="100%" stopColor="#0F3B2E" />
        </linearGradient>
        <linearGradient id="coinGoldMint" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F4D77A" />
          <stop offset="100%" stopColor="#D9A521" />
        </linearGradient>
      </defs>
      <circle cx="38" cy="24" r="11" fill="url(#coinGoldMint)" />
      <circle cx="56" cy="21" r="12" fill="url(#coinGoldMint)" stroke="#FBF8EF" strokeWidth="1.5" />
      <rect x="16" y="25" width="58" height="40" rx="11" fill="url(#walletForestBody)" />
      <rect x="18" y="27" width="54" height="8" rx="4" fill="rgba(255,255,255,0.16)" />
      <rect x="52" y="39" width="26" height="14" rx="7" fill="#9CC63B" />
      <circle cx="60" cy="46" r="3" fill="#0F3B2E" />
    </svg>
  );
}

export function ClayBooksPencilCup({
  className = 'h-24 w-36',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 180 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pedestalForest" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1B6B4F" />
          <stop offset="100%" stopColor="#0F3B2E" />
        </linearGradient>
        <linearGradient id="bookLime" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#C9E27A" />
          <stop offset="100%" stopColor="#9CC63B" />
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="100" rx="74" ry="14" fill="url(#pedestalForest)" />
      <rect x="26" y="75" width="70" height="16" rx="5" fill="#FBF8EF" stroke="#D9A521" strokeWidth="2" />
      <rect x="30" y="61" width="64" height="16" rx="5" fill="url(#bookLime)" />
      <rect x="36" y="65" width="50" height="4" rx="2" fill="rgba(255,255,255,0.35)" />
      <rect x="112" y="24" width="8" height="44" rx="3" transform="rotate(-12 112 24)" fill="#F4D77A" />
      <rect x="128" y="20" width="8" height="48" rx="3" transform="rotate(6 128 20)" fill="#3F9A5C" />
      <rect x="142" y="26" width="8" height="42" rx="3" transform="rotate(14 142 26)" fill="#C9E27A" />
      <rect x="108" y="54" width="38" height="40" rx="10" fill="#14513D" stroke="rgba(255,255,255,0.25)" strokeWidth="2" />
      <ellipse cx="127" cy="54" rx="19" ry="5" fill="#0F3B2E" />
    </svg>
  );
}

export function ClayBooksWithGradCap({
  className = 'h-32 w-44',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 220 150" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="heroGreenBook" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3F9A5C" />
          <stop offset="100%" stopColor="#14513D" />
        </linearGradient>
        <linearGradient id="heroLimeBook" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#C9E27A" />
          <stop offset="100%" stopColor="#9CC63B" />
        </linearGradient>
        <linearGradient id="heroCapForestTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1B6B4F" />
          <stop offset="100%" stopColor="#0F3B2E" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="136" rx="76" ry="10" fill="rgba(15, 59, 46, 0.2)" />
      {/* Bottom forest book */}
      <rect x="38" y="102" width="144" height="24" rx="8" fill="url(#heroGreenBook)" />
      <rect x="46" y="108" width="128" height="10" rx="4" fill="#FBF8EF" />
      {/* Middle lime book */}
      <rect x="48" y="79" width="124" height="24" rx="8" fill="url(#heroLimeBook)" />
      <rect x="56" y="85" width="108" height="10" rx="4" fill="#FBF8EF" />
      {/* Forest green graduation cap with gold tassel */}
      <path d="M74 52 L146 52 L140 72 C122 80 98 80 80 72 Z" fill="#14513D" />
      <path d="M46 44 L110 18 L174 44 L110 68 Z" fill="url(#heroCapForestTop)" />
      <path d="M60 44 L110 24 L160 44 L110 62 Z" fill="rgba(255,255,255,0.12)" />
      <circle cx="110" cy="42" r="4" fill="#D9A521" />
      <path d="M148 53 L148 80" stroke="#D9A521" strokeWidth="4" strokeLinecap="round" />
      <circle cx="148" cy="83" r="5" fill="#F4D77A" />
      <path d="M180 34 L194 26 M184 48 L198 46 M178 60 L190 66" stroke="#D9A521" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
