import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { TmdbLogo } from '@/components/TmdbLogo';
import type { ListMode, ThemeMode } from '@/types/movie';

interface AboutModalProps {
  open: boolean;
  theme: ThemeMode;
  mode: ListMode;
  onClose: () => void;
}

const TMDB_DISCLAIMER =
  'This product uses the TMDB API but is not endorsed or certified by TMDB.';

export function AboutModal({ open, theme, mode, onClose }: AboutModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const themeClass = `${theme === 'light' ? 'theme-light' : 'theme-dark'} ${
    mode === 'best' ? 'mode-best' : 'mode-worst'
  }`;

  return (
    <div
      className={`fixed inset-0 z-50 modal-backdrop flex items-center justify-center p-4 ${themeClass}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-modal-title"
        className="w-full max-w-lg rounded-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--cv-surface)',
          border: '1px solid var(--cv-border)',
          color: 'var(--cv-text)',
        }}
      >
        {/* 头部 */}
        <div
          className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-start justify-between gap-3 border-b"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <div>
            <h2
              id="about-modal-title"
              className="font-serif-display text-lg font-bold tracking-tight"
            >
              关于与数据来源
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--cv-muted)' }}>
              项目说明、电影元数据署名与本地隐私边界。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="cv-focus p-1 rounded cursor-pointer hover:opacity-70"
            style={{ color: 'var(--cv-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 内容区 */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
          {/* 主品牌（视觉层级高于 TMDB 署名） */}
          <section
            className="pb-4 border-b space-y-1.5"
            style={{ borderColor: 'var(--cv-border)' }}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex items-center justify-center w-7 h-7 rounded font-serif-display font-bold text-xs shrink-0"
                style={{
                  border: '1px solid var(--cv-border-strong)',
                  color: 'var(--cv-accent-text)',
                  backgroundColor: 'var(--cv-surface-2)',
                }}
              >
                10
              </span>
              <div>
                <h3 className="font-serif-display text-base font-bold leading-tight">
                  年度电影十佳与十烂
                </h3>
                <p
                  className="font-serif-display text-[11px] leading-tight mt-0.5"
                  style={{ color: 'var(--cv-muted)' }}
                >
                  Annual Film Archive
                </p>
              </div>
            </div>
            <p className="leading-relaxed pt-1" style={{ color: 'var(--cv-muted)' }}>
              面向个人影评记录的年度刊物工作台。你的榜单、短评、评分权重与本地上传海报均保存在当前浏览器的 IndexedDB 中，不会上传至任何账号服务器。
            </p>
          </section>

          {/* TMDB 官方品牌署名 */}
          <section
            className="pb-4 border-b space-y-3"
            style={{ borderColor: 'var(--cv-border)' }}
          >
            <h3 className="text-sm font-semibold">电影数据与海报来源</h3>

            <div
              className="rounded-md p-3.5 space-y-2.5"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <a
                  href="https://www.themoviedb.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="访问 The Movie Database (TMDB) 官网"
                  className="cv-focus inline-flex items-center rounded hover:opacity-90"
                >
                  <TmdbLogo size="md" />
                </a>
                <a
                  href="https://www.themoviedb.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cv-focus inline-flex items-center gap-1 rounded px-1.5 py-0.5 underline underline-offset-2 hover:opacity-80"
                  style={{ color: 'var(--cv-accent-text)' }}
                >
                  <span>themoviedb.org</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>

              <p
                className="font-medium leading-relaxed"
                style={{ color: 'var(--cv-text)' }}
                lang="en"
              >
                {TMDB_DISCLAIMER}
              </p>

              <p className="leading-relaxed" style={{ color: 'var(--cv-muted)' }}>
                本应用在启用在线检索时通过同源代理调用 The Movie Database（TMDB）提供的电影片名、年份、导演、类型与官方 2:3 海报数据，但并非 TMDB 官方产品，亦未获得 TMDB 的认可、背书或认证。
              </p>
            </div>
          </section>

          {/* 隐私与备份提醒 */}
          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold">本地存储与备份提醒</h3>
            <p className="leading-relaxed" style={{ color: 'var(--cv-muted)' }}>
              榜单数据按站点域名隔离存储。更换域名、清理浏览器缓存或迁移设备前，请先点击刊头的「备份 JSON」导出档案；手动上传或粘贴的图片仅在本机压缩并保存。
            </p>
          </section>
        </div>

        {/* 底部固定栏 */}
        <div
          className="shrink-0 px-4 sm:px-5 py-3 flex items-center justify-between gap-3 border-t text-xs"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <span style={{ color: 'var(--cv-faint)' }}>
            MIT License · 个人非官方工具
          </span>
          <button
            type="button"
            onClick={onClose}
            className="cv-focus cv-btn-secondary px-3.5 py-1.5 rounded cursor-pointer"
            style={{
              backgroundColor: 'var(--cv-surface)',
              borderColor: 'var(--cv-border-strong)',
            }}
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
