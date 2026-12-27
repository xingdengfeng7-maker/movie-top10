/**
 * UTF-8 安全将 SVG 字符串转为 Base64 DataURL，确保在所有浏览器与导出 Canvas 中零跨域污染。
 */
export function svgToBase64DataUrl(svg: string): string {
  const bytes = new TextEncoder().encode(svg.trim());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

const DARK_KNIGHT_SVG = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="dk-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0B1320"/>
      <stop offset="52%" stop-color="#1E3148"/>
      <stop offset="100%" stop-color="#090D12"/>
    </linearGradient>
    <radialGradient id="dk-fire" cx="50%" cy="62%" r="48%">
      <stop offset="0%" stop-color="#F29F3D" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#C9591F" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#0B1320" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="200" height="300" fill="url(#dk-sky)"/>
  <circle cx="100" cy="186" r="95" fill="url(#dk-fire)"/>
  <path d="M0 300 L0 170 L20 170 L20 140 L42 140 L42 188 L56 188 L56 96 L82 96 L82 28 L92 14 L92 6 L108 6 L108 14 L118 28 L118 96 L142 96 L142 180 L158 180 L158 128 L180 128 L180 165 L200 165 L200 300 Z" fill="#0A0E14"/>
  <path d="M100 128 C96 144, 86 150, 74 146 C80 160, 76 174, 62 184 C78 180, 91 186, 100 202 C109 186, 122 180, 138 184 C124 174, 120 160, 126 146 C114 150, 104 144, 100 128 Z" fill="#F6B951" fill-opacity="0.92"/>
  <path d="M100 136 C97 148, 88 153, 80 150 C85 162, 81 172, 71 179 C83 177, 93 181, 100 193 C107 181, 117 177, 129 179 C119 172, 115 162, 120 150 C112 153, 103 148, 100 136 Z" fill="#11161F"/>
  <g stroke="#9FC2E0" stroke-opacity="0.16" stroke-width="0.8">
    <line x1="28" y1="20" x2="18" y2="110"/><line x1="62" y1="0" x2="50" y2="95"/>
    <line x1="150" y1="15" x2="138" y2="115"/><line x1="178" y1="40" x2="168" y2="135"/>
    <line x1="36" y1="160" x2="22" y2="275"/><line x1="166" y1="170" x2="152" y2="285"/>
  </g>
  <line x1="26" y1="240" x2="174" y2="240" stroke="#C9A25B" stroke-opacity="0.55" stroke-width="0.8"/>
  <text x="100" y="258" text-anchor="middle" fill="#EAE6DF" font-family="Georgia, serif" font-size="13" letter-spacing="3.5">THE DARK</text>
  <text x="100" y="278" text-anchor="middle" fill="#E8C27A" font-family="Georgia, serif" font-size="16" font-weight="bold" letter-spacing="5">KNIGHT</text>
</svg>
`;

const HAIL_MARY_SVG = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="hm-bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#050811"/>
      <stop offset="55%" stop-color="#0C2136"/>
      <stop offset="100%" stop-color="#19110A"/>
    </linearGradient>
    <radialGradient id="hm-sun" cx="68%" cy="32%" r="45%">
      <stop offset="0%" stop-color="#FFF2C6"/>
      <stop offset="22%" stop-color="#F2B449" stop-opacity="0.9"/>
      <stop offset="65%" stop-color="#B84B1D" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#050811" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hm-arc" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38B2AC" stop-opacity="0"/>
      <stop offset="50%" stop-color="#7EE2D8" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#F6D58E" stop-opacity="0.9"/>
    </linearGradient>
  </defs>
  <rect width="200" height="300" fill="url(#hm-bg)"/>
  <circle cx="136" cy="96" r="88" fill="url(#hm-sun)"/>
  <g fill="#FFFFFF">
    <circle cx="28" cy="36" r="1.1" opacity="0.8"/><circle cx="52" cy="74" r="0.9" opacity="0.6"/>
    <circle cx="88" cy="24" r="1.3" opacity="0.9"/><circle cx="38" cy="128" r="1.0" opacity="0.5"/>
    <circle cx="168" cy="204" r="1.2" opacity="0.7"/><circle cx="24" cy="212" r="0.9" opacity="0.5"/>
    <circle cx="72" cy="164" r="0.8" opacity="0.6"/><circle cx="180" cy="48" r="1.0" opacity="0.65"/>
  </g>
  <path d="M-10 218 Q92 92 214 68" fill="none" stroke="url(#hm-arc)" stroke-width="1.4" stroke-dasharray="4 3"/>
  <circle cx="136" cy="96" r="18" fill="#FFF7DE"/>
  <g transform="translate(88, 128) rotate(-32)">
    <rect x="-18" y="-3" width="36" height="6" rx="2" fill="#DCE5EE"/>
    <polygon points="18,-3 26,0 18,3" fill="#F2B449"/>
    <line x1="-22" y1="0" x2="-40" y2="0" stroke="#7EE2D8" stroke-width="2" stroke-opacity="0.85"/>
    <rect x="-6" y="-12" width="3" height="24" fill="#9EB3C8"/>
  </g>
  <polygon points="48,198 62,190 76,198 76,214 62,222 48,214" fill="none" stroke="#C9A25B" stroke-width="1.1" stroke-opacity="0.7"/>
  <polygon points="62,202 70,198 78,202 78,212 70,216 62,212" fill="#F2B449" fill-opacity="0.22"/>
  <line x1="26" y1="242" x2="174" y2="242" stroke="#7EE2D8" stroke-opacity="0.45" stroke-width="0.8"/>
  <text x="100" y="259" text-anchor="middle" fill="#D8E8EE" font-family="sans-serif" font-size="11" letter-spacing="4">PROJECT</text>
  <text x="100" y="279" text-anchor="middle" fill="#F4C773" font-family="Georgia, serif" font-size="15" font-weight="bold" letter-spacing="3.5">HAIL MARY</text>
</svg>
`;

const EPOCH_SVG = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="ep-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E1012"/>
      <stop offset="50%" stop-color="#3F191C"/>
      <stop offset="100%" stop-color="#0E0B10"/>
    </linearGradient>
    <radialGradient id="ep-glare" cx="50%" cy="44%" r="45%">
      <stop offset="0%" stop-color="#E2584D" stop-opacity="0.85"/>
      <stop offset="55%" stop-color="#87221E" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#0E0B10" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="200" height="300" fill="url(#ep-bg)"/>
  <circle cx="100" cy="132" r="90" fill="url(#ep-glare)"/>
  <circle cx="100" cy="132" r="46" fill="none" stroke="#E0756D" stroke-width="1.2" stroke-opacity="0.55"/>
  <path d="M26 168 L174 96" stroke="#F0A39A" stroke-width="1.5" stroke-opacity="0.5"/>
  <path d="M0 208 L200 182 L200 300 L0 300 Z" fill="#130B0D"/>
  <polygon points="82,188 100,118 118,188" fill="#1F0D10" stroke="#C2413B" stroke-opacity="0.65" stroke-width="1"/>
  <line x1="26" y1="242" x2="174" y2="242" stroke="#C2413B" stroke-opacity="0.6" stroke-width="0.8"/>
  <text x="100" y="260" text-anchor="middle" fill="#EAE0DE" font-family="Georgia, serif" font-size="12" letter-spacing="3">STELLAR EPOCH</text>
  <text x="100" y="278" text-anchor="middle" fill="#E27A74" font-family="sans-serif" font-size="11" letter-spacing="4">FINAL HORIZON</text>
</svg>
`;

const NEON_SVG = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="nn-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#19102A"/>
      <stop offset="55%" stop-color="#301334"/>
      <stop offset="100%" stop-color="#0D0A14"/>
    </linearGradient>
  </defs>
  <rect width="200" height="300" fill="url(#nn-bg)"/>
  <rect x="34" y="42" width="132" height="162" fill="none" stroke="#E05288" stroke-opacity="0.65" stroke-width="1.6"/>
  <rect x="46" y="54" width="108" height="138" fill="none" stroke="#3DCAD6" stroke-opacity="0.55" stroke-width="1"/>
  <line x1="16" y1="158" x2="184" y2="88" stroke="#E05288" stroke-width="2" stroke-opacity="0.5"/>
  <circle cx="100" cy="122" r="24" fill="#3DCAD6" fill-opacity="0.18" stroke="#3DCAD6" stroke-opacity="0.6" stroke-width="1.2"/>
  <line x1="100" y1="122" x2="100" y2="210" stroke="#EAE6DF" stroke-opacity="0.22" stroke-width="1"/>
  <line x1="26" y1="242" x2="174" y2="242" stroke="#C2413B" stroke-opacity="0.55" stroke-width="0.8"/>
  <text x="100" y="260" text-anchor="middle" fill="#EAE6DF" font-family="sans-serif" font-size="13" font-weight="bold" letter-spacing="3.5">NEON</text>
  <text x="100" y="278" text-anchor="middle" fill="#E27A74" font-family="sans-serif" font-size="11" letter-spacing="4">PROTOCOL</text>
</svg>
`;

const DUNE_SVG = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="dn-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#3B2314"/>
      <stop offset="50%" stop-color="#A66A38"/>
      <stop offset="100%" stop-color="#D9A76A"/>
    </linearGradient>
  </defs>
  <rect width="200" height="300" fill="url(#dn-sky)"/>
  <circle cx="100" cy="112" r="34" fill="#FDE6C4" fill-opacity="0.88"/>
  <path d="M0 198 Q65 156 130 190 T200 174 L200 300 L0 300 Z" fill="#5D3219"/>
  <path d="M0 222 Q88 188 158 218 T200 208 L200 300 L0 300 Z" fill="#2A160B"/>
  <line x1="28" y1="244" x2="172" y2="244" stroke="#E5B97E" stroke-opacity="0.6" stroke-width="0.8"/>
  <text x="100" y="270" text-anchor="middle" fill="#F6E3C6" font-family="Georgia, serif" font-size="22" letter-spacing="9">DUNE</text>
</svg>
`;

const PAST_LIVES_SVG = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="pl-bg" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#1E3042"/>
      <stop offset="52%" stop-color="#48667B"/>
      <stop offset="100%" stop-color="#9B8271"/>
    </linearGradient>
  </defs>
  <rect width="200" height="300" fill="url(#pl-bg)"/>
  <circle cx="76" cy="124" r="30" fill="#F2D7B6" fill-opacity="0.22"/>
  <circle cx="128" cy="124" r="30" fill="#132230" fill-opacity="0.26"/>
  <line x1="100" y1="42" x2="100" y2="210" stroke="#F4ECE1" stroke-opacity="0.32" stroke-width="0.9" stroke-dasharray="3 4"/>
  <path d="M0 210 L200 210 L200 300 L0 300 Z" fill="#17232E"/>
  <line x1="28" y1="242" x2="172" y2="242" stroke="#D5C5B2" stroke-opacity="0.55" stroke-width="0.8"/>
  <text x="100" y="264" text-anchor="middle" fill="#F5EFE6" font-family="Georgia, serif" font-size="14" letter-spacing="4">PAST LIVES</text>
  <text x="100" y="280" text-anchor="middle" fill="#C9BEB0" font-family="sans-serif" font-size="10" letter-spacing="3">SEOUL · NEW YORK</text>
</svg>
`;

export const DEMO_POSTERS = {
  knight: svgToBase64DataUrl(DARK_KNIGHT_SVG),
  hailmary: svgToBase64DataUrl(HAIL_MARY_SVG),
  epoch: svgToBase64DataUrl(EPOCH_SVG),
  neon: svgToBase64DataUrl(NEON_SVG),
  dune: svgToBase64DataUrl(DUNE_SVG),
  pastlives: svgToBase64DataUrl(PAST_LIVES_SVG),
} as const;

export function buildFallbackPoster(title: string): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 12);
  const svg = `
<svg viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fb-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#272A30"/>
      <stop offset="100%" stop-color="#17191D"/>
    </linearGradient>
  </defs>
  <rect width="200" height="300" fill="url(#fb-bg)"/>
  <rect x="18" y="18" width="164" height="264" fill="none" stroke="#9A742B" stroke-opacity="0.45" stroke-width="1"/>
  <text x="100" y="148" text-anchor="middle" fill="#EAE6DF" font-family="sans-serif" font-size="16" font-weight="bold">${safeTitle || 'FILM'}</text>
  <text x="100" y="256" text-anchor="middle" fill="#9AA0A8" font-family="Georgia, serif" font-size="10" letter-spacing="3">CUSTOM POSTER</text>
</svg>`;
  return svgToBase64DataUrl(svg);
}
