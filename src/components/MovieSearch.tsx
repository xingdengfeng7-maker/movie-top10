import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Loader2, Search, X } from 'lucide-react';
import { TmdbLogo } from '@/components/TmdbLogo';
import { PosterThumbnail } from './PosterThumbnail';
import { fetchPoster } from '@/lib/image';
import { DEMO_CATALOG } from '@/lib/presets';
import { allowPersonalKey, hasTmdbKey, movieDetails, searchMovies, serverAvailable } from '@/lib/tmdb';
import type { MovieSearchResult } from '@/types/search';

interface Props {
  onSelect: (item: MovieSearchResult) => void;
  onManual: (item: Pick<MovieSearchResult, 'title' | 'originalTitle' | 'year' | 'director' | 'genre'>
    & Partial<Pick<MovieSearchResult, 'source' | 'externalId' | 'posterUrl'>>) => void;
}

function languageLabel(code?: string | null): string {
  if (code === 'zh') return '中文';
  if (code === 'en') return '英文';
  return '无字';
}

export function MovieSearch({ onSelect, onManual }: Props) {
  const [query, setQuery] = useState('');
  const [online, setOnline] = useState<MovieSearchResult[]>([]);
  const [selected, setSelected] = useState<MovieSearchResult>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const active = useRef<AbortController | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(() => allowPersonalKey ? hasTmdbKey() : null);
  const [visibleCount, setVisibleCount] = useState(1);
  const [resultCount, setResultCount] = useState(4);
  const [statusError, setStatusError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [composing, setComposing] = useState(false);
  useEffect(() => {
    if (allowPersonalKey) return;
    const controller = new AbortController();
    void serverAvailable(controller.signal).then(available => {
      if (!controller.signal.aborted) setEnabled(available);
    }).catch((reason: Error) => {
      if (controller.signal.aborted) return;
      setStatusError(reason.message);
      setEnabled(false);
    });
    return () => controller.abort();
  }, [attempt]);
  const term = query.trim();
  const demos = DEMO_CATALOG.filter(item =>
    [item.title, item.originalTitle, item.director, item.year]
      .some(field => field.toLowerCase().includes(term.toLowerCase())));
  const matches = online.length ? online : demos;
  useEffect(() => {
    setOnline([]);
    setResultCount(4);
    setError('');
    setBusy('');
    if (!enabled || !term || composing) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy('正在检索 TMDB…');
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchMovies(term, controller.signal);
        if (!controller.signal.aborted) setOnline(results);
      } catch (reason) {
        if (!controller.signal.aborted) setError((reason as Error).message);
      } finally {
        if (!controller.signal.aborted) setBusy('');
      }
    }, 320);
    return () => {
      clearTimeout(timer);
      active.current?.abort();
    };
  }, [term, enabled, composing, attempt]);

  async function choose(item: MovieSearchResult) {
    if (item.source === 'demo') return onSelect(item);
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setBusy('正在读取影片资料和海报…');
    try {
      const data = await movieDetails(item, controller.signal);
      if (!controller.signal.aborted) {
        // 多版时先只下载默认封面，用户展开后再请求其他版本。
        setVisibleCount((data.posters?.length ?? 0) > 2 ? 1 : 2);
        setSelected(data);
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        setOnline([]);
        setError((reason as Error).message);
      }
    } finally {
      if (!controller.signal.aborted) setBusy('');
    }
  }

  async function confirm(item: MovieSearchResult) {
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setBusy('正在保存海报…');
    try {
      const posterUrl = item.posterUrl.startsWith('data:') ? item.posterUrl
        : await fetchPoster(item.posterUrl, controller.signal);
      if (!controller.signal.aborted) onSelect({ ...item, posterUrl });
    } catch (reason) {
      if (!controller.signal.aborted) setError((reason as Error).message);
    } finally {
      if (!controller.signal.aborted) setBusy('');
    }
  }

  if (selected) {
    const meta = [selected.year, selected.director, selected.genre].filter(Boolean).join(' / ');
    const preview = selected.posters?.find(p => p.fullUrl === selected.posterUrl)?.previewUrl ?? selected.posterUrl;
    return (
      <section className="flex flex-col flex-1 min-h-0 text-xs">
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
            <div className="w-32 sm:w-40 shrink-0 poster-frame">
              <PosterThumbnail
                className="w-full h-full object-cover block"
                src={preview}
                title={selected.title}
                alt="选中海报"
                onFailure={setError}
              />
            </div>

            <div className="min-w-0 flex-1 w-full space-y-3">
              <div className="space-y-1 text-center sm:text-left">
                <h3
                  className="font-bold text-lg tracking-tight break-words"
                  style={{ color: 'var(--cv-text)' }}
                >
                  {selected.title}
                </h3>
                {selected.originalTitle && selected.originalTitle !== selected.title && (
                  <p
                    className="font-serif-display text-sm break-words"
                    style={{ color: 'var(--cv-muted)' }}
                  >
                    {selected.originalTitle}
                  </p>
                )}
                {meta && (
                  <p className="leading-relaxed" style={{ color: 'var(--cv-muted)' }}>
                    {meta}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--cv-border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium" style={{ color: 'var(--cv-text)' }}>
                    {selected.posters?.length
                      ? `选择官方海报 · 2:3（共 ${selected.posters.length} 版）`
                      : '暂无官方海报，可使用默认封面或手动上传。'}
                  </span>
                </div>

                {selected.posters && selected.posters.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 max-h-52 gap-2 overflow-y-auto p-0.5 pr-1">
                    {selected.posters.slice(0, visibleCount).map((option, i) => {
                      const activePoster = selected.posterUrl === option.fullUrl;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-label={`海报版本 ${i + 1}`}
                          aria-pressed={activePoster}
                          disabled={!!busy}
                          onClick={() => {
                            setError('');
                            setSelected({ ...selected, posterUrl: option.fullUrl });
                          }}
                          className="cv-focus relative rounded overflow-hidden cursor-pointer disabled:opacity-50 transition-colors"
                          style={{
                            border: activePoster
                              ? '2px solid var(--cv-accent)'
                              : '1px solid var(--cv-border)',
                            backgroundColor: 'var(--cv-surface-2)',
                          }}
                        >
                          <PosterThumbnail
                            alt=""
                            title={selected.title}
                            src={option.previewUrl}
                            onRateLimit={setError}
                            className="w-full aspect-[2/3] object-cover block"
                          />
                          {activePoster && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center"
                              style={{
                                backgroundColor: 'var(--cv-accent)',
                                color: 'var(--cv-btn-fg)',
                              }}
                            >
                              <Check className="w-2.5 h-2.5" strokeWidth={3} />
                            </span>
                          )}
                          <span
                            className="absolute inset-x-0 bottom-0 py-0.5 text-center text-[10px] leading-tight"
                            style={{
                              backgroundColor: 'rgba(16, 16, 16, 0.68)',
                              color: '#F5F4F0',
                            }}
                          >
                            {languageLabel(option.language)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {visibleCount < (selected.posters?.length ?? 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="tnum text-[11px]" style={{ color: 'var(--cv-faint)' }}>
                      已显示 {Math.min(visibleCount, selected.posters?.length ?? 0)} / {selected.posters?.length ?? 0} 版
                    </span>
                    <button
                      type="button"
                      className="cv-focus cv-btn-secondary rounded px-3 py-1.5 cursor-pointer disabled:opacity-45"
                      disabled={!!busy}
                      onClick={() => setVisibleCount(n => n + 5)}
                    >
                      加载更多海报
                    </button>
                  </div>
                )}
                <div
                  className="flex flex-wrap items-center gap-2 pt-2 border-t text-[11px]"
                  style={{ borderColor: 'var(--cv-border-subtle)', color: 'var(--cv-faint)' }}
                >
                  <TmdbLogo size="sm" />
                  <span>数据与海报由 TMDB 提供（非官方认证）</span>
                </div>
              </div>
            </div>
          </div>
        </div>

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

        <div
          className="shrink-0 px-4 sm:px-5 py-3 flex flex-wrap items-center gap-2 border-t"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <button
            type="button"
            autoFocus
            disabled={!!busy}
            onClick={() => setSelected(undefined)}
            className="cv-focus cv-btn-secondary mr-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded cursor-pointer disabled:opacity-45"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回检索
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => onManual(selected)}
            className="cv-focus cv-btn-secondary px-3 py-1.5 rounded cursor-pointer disabled:opacity-45"
          >
            手动补充 / 上传海报
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => confirm(selected)}
            className="cv-focus cv-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded cursor-pointer disabled:opacity-50"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {busy || '确认选用'}
          </button>
        </div>
      </section>
    );
  }

  const notice = statusError || (enabled === null ? '正在检查 TMDB 服务…'
    : !enabled ? (allowPersonalKey ? '未配置 TMDB Key，可在评分设置中填写。' : '本站暂未启用 TMDB 或服务不可用。')
    : error || (term && !online.length ? 'TMDB 未找到匹配影片。' : ''));

  const switchToManual = () => onManual({
    title: term,
    originalTitle: '',
    year: '',
    director: '',
    genre: '',
  });

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3 text-xs">
      <div className="relative">
        <Search
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: 'var(--cv-muted)' }}
        />
        <input
          autoFocus
          type="search"
          maxLength={100}
          value={query}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={event => {
            // Firefox 可能先结束组词再派发 input，重渲染前同步已提交的片名。
            setQuery(event.currentTarget.value);
            setComposing(false);
          }}
          onChange={event => setQuery(event.target.value)}
          placeholder={enabled ? '输入中文或英文片名检索 TMDB' : '检索示范片库中的片名、导演或年份'}
          className="cv-input w-full rounded-md pl-9 pr-8 py-2 text-sm"
          style={{
            backgroundColor: 'var(--cv-surface-2)',
            border: '1px solid var(--cv-border-strong)',
            color: 'var(--cv-text)',
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="清空检索词"
            onClick={() => setQuery('')}
            className="cv-focus absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded cursor-pointer hover:opacity-70"
            style={{ color: 'var(--cv-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <p
        role="status"
        className="flex flex-wrap items-center gap-2 rounded px-3 py-2 leading-relaxed"
        style={{
          backgroundColor: 'var(--cv-surface-2)',
          border: error ? '1px solid var(--cv-err)' : '1px dashed var(--cv-border-strong)',
          color: error ? 'var(--cv-err)' : 'var(--cv-muted)',
        }}
      >
        {(busy || enabled === null) && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
        {online.length > 0 && !busy && <TmdbLogo size="sm" />}
        <span>
          {busy || (online.length > 0 && error) ||
            (online.length
              ? `TMDB 在线结果（共 ${online.length} 部）· 数据由 TMDB 提供（非官方认证），选择电影后可预览多版海报`
              : `${notice} 当前显示示范片库，可切换至手动录入。`)}
        </span>
        {!busy && (error || statusError) && (
          <button
            type="button"
            className="cv-focus cv-btn-secondary rounded px-3 py-1.5 cursor-pointer"
            onClick={() => {
              setStatusError('');
              if (!allowPersonalKey) setEnabled(null);
              setAttempt(n => n + 1);
            }}
          >
            重试检索
          </button>
        )}
      </p>

      {busy ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-hidden="true">
          {[0, 1].map(idx => (
            <div
              key={idx}
              className="flex gap-3 items-center p-2.5 rounded-md border animate-pulse"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                borderColor: 'var(--cv-border)',
              }}
            >
              <div
                className="w-12 aspect-[2/3] rounded shrink-0"
                style={{ backgroundColor: 'var(--cv-border)' }}
              />
              <div className="flex-1 space-y-2">
                <div
                  className="h-3.5 w-3/4 rounded"
                  style={{ backgroundColor: 'var(--cv-border)' }}
                />
                <div
                  className="h-3 w-1/2 rounded"
                  style={{ backgroundColor: 'var(--cv-border-subtle)' }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {matches.slice(0, resultCount).map(item => (
            <button
              key={`${item.source}-${item.externalId}`}
              type="button"
              onClick={() => choose(item)}
              className="cv-focus flex gap-3 items-center min-w-0 p-2.5 rounded-md text-left cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = 'var(--cv-accent)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'var(--cv-border)';
              }}
            >
              <div className="w-12 shrink-0 poster-frame">
                <PosterThumbnail
                  alt=""
                  title={item.title}
                  className="w-full h-full object-cover block"
                  src={item.posterUrl}
                  onRateLimit={setError}
                />
              </div>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-start justify-between gap-2">
                  <strong
                    className="block text-sm truncate"
                    style={{ color: 'var(--cv-text)' }}
                  >
                    {item.title}
                  </strong>
                  <span
                    className="shrink-0 text-[10px] px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: 'var(--cv-surface)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-faint)',
                    }}
                  >
                    {item.source === 'tmdb' ? 'TMDB' : '示范'}
                  </span>
                </span>
                {item.originalTitle && (
                  <span
                    className="block font-serif-display truncate"
                    style={{ color: 'var(--cv-muted)' }}
                  >
                    {item.originalTitle}
                  </span>
                )}
                <span
                  className="block truncate"
                  style={{ color: 'var(--cv-faint)' }}
                >
                  {[item.year, item.director].filter(Boolean).join(' / ') || '选择后查看详情'}
                </span>
              </span>
            </button>
          ))}
          {resultCount < matches.length && (
            <button
              type="button"
              className="cv-focus cv-btn-secondary sm:col-span-2 rounded px-3 py-2 cursor-pointer"
              onClick={() => setResultCount(n => n + 4)}
            >
              加载更多影片
            </button>
          )}
          {enabled !== null && !matches.length && (
            <div
              className="sm:col-span-2 py-8 px-4 rounded-md text-center space-y-2.5"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px dashed var(--cv-border-strong)',
                color: 'var(--cv-muted)',
              }}
            >
              <p>没有找到匹配的影片。转到手动录入后会保留你输入的片名。</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  className="cv-focus cv-btn-secondary px-3 py-1.5 rounded cursor-pointer"
                  onClick={() => setQuery('')}
                >
                  查看全部示范电影
                </button>
                <button
                  type="button"
                  className="cv-focus cv-btn-secondary px-3 py-1.5 rounded cursor-pointer"
                  onClick={switchToManual}
                >
                  转手动录入
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
