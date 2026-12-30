import { Modal } from './Modal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Upload, X } from 'lucide-react';
import { buildFallbackPoster } from '@/lib/demo-posters';
import { compressPoster, fetchPoster } from '@/lib/image';
import { PosterThumbnail } from './PosterThumbnail';
import { MovieSearch } from './MovieSearch';
import type { ManualDraft, MovieSearchResult } from '@/types/search';
import type { ListMode, MovieChange, MovieDetails, MovieEntry, ThemeMode } from '@/types/movie';

export type PickerInitialTab = 'search' | 'manual';

interface MoviePickerModalProps {
  rank: number;
  initialTab: PickerInitialTab;
  existingMovie: MovieEntry | null;
  theme: ThemeMode;
  mode: ListMode;
  onClose: () => void;
  onSave: (movie: MovieDetails, change: MovieChange) => void;
}

function sameMovie(previous: MovieEntry, next: MovieDetails) {
  if (previous.source === next.source && previous.externalId && next.externalId) {
    return previous.externalId === next.externalId;
  }
  return previous.title.trim() === next.title.trim() && previous.year.trim() === next.year.trim();
}

export function MoviePickerModal({
  rank,
  initialTab,
  existingMovie,
  theme,
  mode,
  onClose,
  onSave,
}: MoviePickerModalProps) {
  const [tab, setTab] = useState<PickerInitialTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const operation = useRef(0);
  const [replacement, setReplacement] = useState<MovieDetails | null>(null);
  const [preview, setPreview] = useState<MovieSearchResult>();

  // 手动录入字段
  const [title, setTitle] = useState(existingMovie?.title ?? '');
  const [originalTitle, setOriginalTitle] = useState(existingMovie?.originalTitle ?? '');
  const [year, setYear] = useState(existingMovie?.year ?? '');
  const [director, setDirector] = useState(existingMovie?.director ?? '');
  const [genre, setGenre] = useState(existingMovie?.genre ?? '');
  const [posterUrl, setPosterUrl] = useState(existingMovie?.posterUrl ?? '');
  const [selectedFilm, setSelectedFilm] = useState<Pick<MovieDetails, 'title' | 'year' | 'source' | 'externalId'>>();
  const fileRef = useRef<HTMLInputElement | null>(null);

  // 顶部标签、详情底栏和粘贴图片共用当前预览。没有预览时保留原手动草稿。
  const openManual = useCallback((item?: ManualDraft) => {
    if (item) {
      setSelectedFilm(item);
      setTitle(item.title);
      setOriginalTitle(item.originalTitle);
      setYear(item.year);
      setDirector(item.director);
      setGenre(item.genre);
      setPosterUrl(item.posterUrl?.startsWith('/tmdb-img/w780/') ? item.posterUrl : '');
      setError('');
      setPreview(undefined);
    }
    setTab('manual');
  }, []);

  const handleFileUpload = useCallback(async (file: File) => {
    const id = ++operation.current;
    setBusy(true);
    setError('');
    try {
      const src = await compressPoster(file);
      if (id === operation.current) setPosterUrl(src);
    } catch (reason) {
      if (id === operation.current) setError((reason as Error).message);
    } finally {
      if (id === operation.current) setBusy(false);
    }
  }, []);

  useEffect(() => () => { operation.current++; }, []);
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (replacement) return;
      const data = event.clipboardData;
      const image = Array.from(data?.files ?? []).find(file => file.type.startsWith('image/'))
        ?? Array.from(data?.items ?? []).find(item => item.type.startsWith('image/'))?.getAsFile();
      if (!image) return;
      event.preventDefault();
      openManual(preview);
      void handleFileUpload(image);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [handleFileUpload, replacement, openManual, preview]);

  const themeClass = `${theme === 'light' ? 'theme-light' : 'theme-dark'} ${
    mode === 'best' ? 'mode-best' : 'mode-worst'
  }`;

  const reusedPoster = replacement?.source === 'manual' && replacement.posterUrl === existingMovie?.posterUrl;
  const save = (movie: MovieDetails, change: MovieChange) => {
    const details = change === 'reset' && reusedPoster
      ? { ...movie, posterUrl: buildFallbackPoster(movie.title) } : movie;
    onSave(details, change);
    onClose();
  };

  const submit = (movie: MovieDetails) => {
    if (!existingMovie) return save(movie, 'reset');
    if (!sameMovie(existingMovie, movie)) {
      setReplacement(movie);
      return;
    }
    if (movie.source === 'manual') {
      // 同片手动换图或补充资料时，不丢失原有的片库标识。
      save({ ...movie, source: existingMovie.source, externalId: existingMovie.externalId }, 'same');
    } else {
      save(movie, 'same');
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = title.trim();
    if (!safeTitle || busy) return;
    const id = ++operation.current;
    let poster = posterUrl.trim() || buildFallbackPoster(safeTitle);
    if (!poster.startsWith('data:')) {
      setBusy(true);
      try {
        poster = await fetchPoster(poster);
        if (id !== operation.current) return;
      } catch (reason) {
        if (id === operation.current) setError((reason as Error).message);
        return;
      } finally {
        if (id === operation.current) setBusy(false);
      }
    }
    const selected = selectedFilm?.title === safeTitle && selectedFilm.year === year.trim() ? selectedFilm : null;
    submit({
      source: selected?.source ?? 'manual',
      externalId: selected?.externalId,
      title: safeTitle,
      originalTitle: originalTitle.trim(),
      year: year.trim(),
      director: director.trim(),
      genre: genre.trim(),
      posterUrl: poster,
    });
  };

  const official = /^\/tmdb-img\/w780\/[\w-]+\.(?:jpe?g|png|webp)$/i.test(posterUrl);
  const previewSrc = official ? posterUrl.replace('/w780/', '/w185/')
    : posterUrl.startsWith('data:') ? posterUrl : buildFallbackPoster(title.trim() || 'FILM');

  return (
    <Modal titleId="movie-picker-title" themeClass={themeClass} onClose={onClose}>
      <div className="modal-panel max-w-2xl">
        {/* 顶部标题与 Tab */}
        <div
          className="shrink-0 px-4 sm:px-5 pt-4 pb-3 border-b space-y-3"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="movie-picker-title"
                className="font-serif-display text-lg font-bold tracking-tight"
              >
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
              className="cv-focus p-1 rounded cursor-pointer hover:opacity-70 shrink-0"
              style={{ color: 'var(--cv-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className="inline-flex rounded p-0.5 text-xs"
            style={{
              backgroundColor: 'var(--cv-surface)',
              border: '1px solid var(--cv-border)',
            }}
          >
            <button
              type="button"
              disabled={busy}
              aria-pressed={tab === 'search'}
              onClick={() => setTab('search')}
              className="cv-focus px-3 py-1 rounded cursor-pointer disabled:opacity-50"
              style={
                tab === 'search'
                  ? {
                      backgroundColor: 'var(--cv-accent)',
                      color: 'var(--cv-btn-fg)',
                      fontWeight: 500,
                    }
                  : { color: 'var(--cv-muted)' }
              }
            >
              检索电影
            </button>
            <button
              type="button"
              aria-pressed={tab === 'manual'}
              onClick={() => openManual(preview)}
              className="cv-focus px-3 py-1 rounded cursor-pointer"
              style={
                tab === 'manual'
                  ? {
                      backgroundColor: 'var(--cv-accent)',
                      color: 'var(--cv-btn-fg)',
                      fontWeight: 500,
                    }
                  : { color: 'var(--cv-muted)' }
              }
            >
              手动录入 / 本地上传海报
            </button>
          </div>
        </div>

        {/* 内容区 */}
        {tab === 'search' ? (
          <MovieSearch
            selected={preview}
            setSelected={setPreview}
            onSelect={({ source, externalId, title, originalTitle, year, director, genre, posterUrl }) =>
              submit({ source, externalId, title, originalTitle, year, director, genre, posterUrl })}
            onManual={openManual}
          />
        ) : (
          <form onSubmit={handleManualSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              <fieldset disabled={busy} className="flex flex-col sm:flex-row gap-4 min-w-0">
                {/* 海报预览与上传 */}
                <div className="w-[128px] shrink-0 space-y-2 mx-auto sm:mx-0">
                  <div className="poster-frame">
                    <PosterThumbnail
                      title={title}
                      onFailure={setError}
                      src={previewSrc}
                      alt="海报预览"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="cv-focus cv-btn-secondary w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs cursor-pointer"
                    style={{ borderColor: 'var(--cv-border-strong)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    上传 / Ctrl+V
                  </button>
                  {posterUrl && (
                    <button type="button" className="cv-focus cv-btn-secondary w-full rounded py-1 text-xs"
                      onClick={() => { setPosterUrl(''); setError(''); }}>
                      移除海报
                    </button>
                  )}
                  <p
                    className="text-[11px] leading-snug text-center"
                    style={{ color: 'var(--cv-faint)' }}
                  >
                    自动压缩为 WebP / JPEG
                  </p>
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
                      autoFocus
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
                      海报链接（可选，保存时下载，需允许跨域）
                    </span>
                    <input
                      type="text"
                      value={posterUrl.startsWith('data:') ? '' : posterUrl}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value.trim().startsWith('data:')) {
                          setError('请使用上传或 Ctrl+V 粘贴图片');
                          return;
                        }
                        setError('');
                        setPosterUrl(value);
                      }}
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
              </fieldset>
              {error && (
                <p
                  role="alert"
                  className="rounded px-3 py-2 text-xs leading-relaxed"
                  style={{
                    color: 'var(--cv-err)',
                    border: '1px solid var(--cv-err)',
                    backgroundColor: 'var(--cv-surface-2)',
                  }}
                >
                  {error}
                </p>
              )}
              {busy && (
                <p
                  role="status"
                  className="inline-flex items-center gap-1.5 text-xs"
                  style={{ color: 'var(--cv-muted)' }}
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  正在处理海报…
                </p>
              )}
            </div>

            <div
              className="shrink-0 px-4 sm:px-5 py-3 flex items-center justify-end gap-2 border-t text-xs"
              style={{
                borderColor: 'var(--cv-border)',
                backgroundColor: 'var(--cv-surface-2)',
              }}
            >
              <button
                type="button"
                onClick={onClose}
                className="cv-focus cv-btn-secondary px-3 py-1.5 rounded cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busy || !title.trim()}
                className="cv-focus cv-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 rounded cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {existingMovie ? '保存修改' : `插入第 ${rank} 名`}
              </button>
            </div>
          </form>
        )}
      </div>
      {replacement && existingMovie && (
        <Modal titleId="replace-title" themeClass={themeClass} onClose={() => setReplacement(null)}>
          <div className="modal-panel max-w-md">
            <div className="overflow-y-auto space-y-4 p-5 text-sm break-words">
              <h2 id="replace-title" className="font-serif-display text-lg font-bold">更换第 {rank} 名电影</h2>
              <p>
                将《{existingMovie.title}》{existingMovie.year && `（${existingMovie.year}）`}
                换为《{replacement.title}》{replacement.year && `（${replacement.year}）`}。
              </p>
              <p>
                重置会清空短评，六维评分恢复为每项 {mode === 'best' ? '8.0' : '3.0'} 分。
                {reusedPoster && '旧海报将换成新片名占位图。'}
                若只是修正片名或年份，可保留原评价。
              </p>
              <div className="flex flex-wrap justify-end gap-2 text-xs">
                <button type="button" className="cv-focus cv-btn-secondary rounded px-3 py-2" onClick={() => setReplacement(null)}>
                  返回
                </button>
                <button type="button" className="cv-focus cv-btn-secondary rounded px-3 py-2" onClick={() => save(replacement, 'keep')}>
                  保留评分与短评
                </button>
                <button type="button" className="cv-focus cv-btn-primary rounded px-3 py-2" onClick={() => save(replacement, 'reset')}>
                  更换并重置
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
