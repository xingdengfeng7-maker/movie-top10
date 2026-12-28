import tmdbLogoUrl from '@/assets/tmdb-logo-short.svg';

interface TmdbLogoProps {
  size?: 'sm' | 'md';
}

/**
 * 原样展示 TMDB 官方批准的 blue_short SVG（不改色、不重绘、不拉伸、不旋转）。
 * 统一置于 TMDB 品牌深蓝底板（#0D253F）上，确保浅色纸媒与深色暗房双主题均具备高对比度。
 */
export function TmdbLogo({ size = 'md' }: TmdbLogoProps) {
  const paddingClass = size === 'sm' ? 'px-1.5 py-0.5 rounded-[3px]' : 'px-2.5 py-1.5 rounded';
  const heightClass = size === 'sm' ? 'h-2.5' : 'h-4';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${paddingClass}`}
      style={{ backgroundColor: '#0D253F' }}
    >
      <img
        src={tmdbLogoUrl}
        alt="TMDB"
        className={`${heightClass} w-auto block`}
      />
    </span>
  );
}
