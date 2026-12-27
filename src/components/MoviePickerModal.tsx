import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Upload, X } from 'lucide-react';
import { buildFallbackPoster } from '@/lib/demo-posters';
import { DEMO_CATALOG } from '@/lib/presets';
import type { ListMode, MovieEntry, ThemeMode } from '@/types/movie';
import type { MovieSearchResult } from '@/types/search';

export type PickerInitialTab = 'search' | 'manual';

interface MoviePickerModalProps {
  open: boolean;
  rank: number;
  initialTab: PickerInitialTab;
  existingMovie: MovieEntry | null;
  theme: ThemeMode;
  mode: ListMode;
  onClose: () => void;
  onSelectResult: (result: MovieSearchResult) => void;
  onSubmitManual: (payload: {
    title: string;
    originalTitle: string;
    year: string;
    director: string;
    genre: string;
    posterUrl: string;
  }) => void;
}

export function MoviePickerModal({
  open,
  rank,
  initialTab,
  existingMovie,
  theme,
  mode,
  onClose,
  onSelectResult,
  onSubmitManual,
}: MoviePickerModalProps) {
  const [tab, setTab] = useState<PickerInitialTab>(initialTab);
  const [query, setQuery] = useState('');

  // 手动录入字段
  const [title, setTitle] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [year, setYear] = useState('');
  const [director, setDirector] = useState('');
  const [genre, setGenre] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setQuery('');
    if (existingMovie) {
      setTitle(existingMovie.title);
      setOriginalTitle(existingMovie.originalTitle);
      setYear(existingMovie.year);
      setDirector(existingMovie.director);
      setGenre(existingMovie.genre);
      setPosterUrl(existingMovie.posterUrl);
    } else {
      setTitle('');
      setOriginalTitle('');
      setYear('');
      setDirector('');
      setGenre('');
      setPosterUrl('');
    }
  }, [open, initialTab, existingMovie]);

  // TODO(Stage 2 - Codex): 接入真实 TMDB API 在线搜索（走 /tmdb-api 代理 + 多版官方 2:3 海报选择器 + 无 Key 优雅降级）
  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_CATALOG;
    return DEMO_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.originalTitle.toLowerCase().includes(q) ||
        item.director.toLowerCase().includes(q) ||
        item.year.includes(q),
    );
  }, [query]);

  if (!open) return null;

  const themeClass = `${theme === 'light' ? 'theme-light' : 'theme-dark'} ${
    mode === 'best' ? 'mode-best' : 'mode-worst'
  }`;

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPosterUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = title.trim();
    if (!safeTitle) return;
    onSubmitManual({
      title: safeTitle,
      originalTitle: originalTitle.trim(),
      year: year.trim(),
      director: director.trim(),
      genre: genre.trim(),
      posterUrl: posterUrl.trim() || buildFallbackPoster(safeTitle),
    });
    onClose();
  };

  const previewSrc = posterUrl.trim() || buildFallbackPoster(title.trim() || 'FILM');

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
        className="w-full max-w-2xl rounded-lg overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--cv-surface)',
          border: '1px solid var(--cv-border)',
          color: 'var(--cv-text)',
        }}
      >
        {/* 顶部标题与 Tab */}
        <div
          className="px-5 pt-4 pb-3 border-b space-y-3"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-lg font-bold tracking-tight">
                {existingMovie
                  ? `更换第 ${rank} 名电影 / 海报`
                  : `为第 ${rank} 名添加电影`}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--cv-muted)' }}>
                可从片库检索快速填入，或手动输入信息并上传本地 2:3 海报。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="p-1 rounded cursor-pointer hover:opacity-70"
              style={{ color: 'var(--cv-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex rounded p-0.5 text-xs" style={{ backgroundColor: 'var(--cv-surface)', border: '1px solid var(--cv-border)' }}>
            <button
              type="button"
              onClick={() => setTab('search')}
              className="px-3 py-1 rounded cursor-pointer"
              style={
                tab === 'search'
                  ? { backgroundColor: 'var(--cv-accent)', color: 'var(--cv-btn-fg)', fontWeight: 500 }
                  : { color: 'var(--cv-muted)' }
              }
            >
              检索电影
            </button>
            <button
              type="button"
              onClick={() => setTab('manual')}
              className="px-3 py-1 rounded cursor-pointer"
              style={
                tab === 'manual'
                  ? { backgroundColor: 'var(--cv-accent)', color: 'var(--cv-btn-fg)', fontWeight: 500 }
                  : { color: 'var(--cv-muted)' }
              }
            >
              手动录入 / 本地上传海报
            </button>
          </div>
        </div>

        {/* 内容区 */}
        {tab === 'search' ? (
          <div className="p-5 space-y-4">
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--cv-muted)' }}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="输入中文片名、英文原名、导演或年份..."
                className="cv-input w-full rounded-md pl-9 pr-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border-strong)',
                  color: 'var(--cv-text)',
                }}
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
              {filteredResults.length === 0 ? (
                <div
                  className="sm:col-span-2 py-8 text-center text-xs"
                  style={{ color: 'var(--cv-muted)' }}
                >
                  未在当前示范片库中找到匹配项，可切换至「手动录入 / 本地上传海报」直接添加。
                </div>
              ) : (
                filteredResults.map((item) => (
                  <button
                    key={item.externalId}
                    type="button"
                    onClick={() => {
                      onSelectResult(item);
                      onClose();
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-md text-left cursor-pointer hover:opacity-90 transition-opacity"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                    }}
                  >
                    <div className="w-[48px] shrink-0 poster-frame">
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        className="w-full h-full object-cover block"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold truncate">
                        {item.title}
                      </div>
                      <div
                        className="text-xs font-serif-display truncate"
                        style={{ color: 'var(--cv-muted)' }}
                      >
                        {item.originalTitle}
                      </div>
                      <div
                        className="text-xs truncate"
                        style={{ color: 'var(--cv-faint)' }}
                      >
                        {item.year} / {item.director}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div
              className="rounded-md px-3 py-2 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px dashed var(--cv-border-strong)',
                color: 'var(--cv-muted)',
              }}
            >
              当前为 Stage 1 本地示范片库（6 部）。Stage 2 将由 Codex 正式接入 TMDB 在线中英文检索与多版官方海报选择器。
            </div>
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-4">
              {/* 海报预览与上传 */}
              <div className="w-[128px] shrink-0 space-y-2 mx-auto sm:mx-0">
                <div className="poster-frame">
                  <img
                    src={previewSrc}
                    alt="海报预览"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--cv-surface-2)',
                    border: '1px solid var(--cv-border-strong)',
                    color: 'var(--cv-text)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  上传图片
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* 表单字段 */}
              <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="sm:col-span-2 block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>中文片名 *</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="例如：奥本海默"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border-strong)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>外文原名</span>
                  <input
                    type="text"
                    value={originalTitle}
                    onChange={(e) => setOriginalTitle(e.target.value)}
                    placeholder="Oppenheimer"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>上映年份</span>
                  <input
                    type="text"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="2026"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm tnum"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>导演</span>
                  <input
                    type="text"
                    value={director}
                    onChange={(e) => setDirector(e.target.value)}
                    placeholder="导演姓名"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>类型</span>
                  <input
                    type="text"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="剧情 / 传记"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>
                    海报图片链接（可选，与上传图片二选一）
                  </span>
                  <input
                    type="text"
                    value={posterUrl.startsWith('data:') ? '' : posterUrl}
                    onChange={(e) => setPosterUrl(e.target.value)}
                    placeholder="粘贴 https://... 图片地址（留空使用本地默认海报）"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-xs"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>
              </div>
            </div>

            <div
              className="pt-3 flex items-center justify-end gap-2 border-t text-xs"
              style={{ borderColor: 'var(--cv-border)' }}
            >
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-text)',
                }}
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded font-medium cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--cv-accent)',
                  color: 'var(--cv-btn-fg)',
                }}
              >
                {existingMovie ? '保存修改' : `插入第 ${rank} 名`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
