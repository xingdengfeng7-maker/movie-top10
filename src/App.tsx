import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, Redo2 } from 'lucide-react';
import { useArchive } from '@/lib/useArchive';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { AboutModal } from '@/components/AboutModal';
import { BoardHeader } from '@/components/BoardHeader';
import { EmptyRankSlot } from '@/components/EmptyRankSlot';
import { ExportBoardView } from '@/components/ExportBoardView';
import {
  MoviePickerModal,
  type PickerInitialTab,
} from '@/components/MoviePickerModal';
import { MovieRankRow } from '@/components/MovieRankRow';
import { ScoringSettingsModal } from '@/components/ScoringSettingsModal';
import { TopBar } from '@/components/TopBar';
import {
  createDefaultScores,
  createEmptySlots,
  createEmptyYearBoard,
  createId,
} from '@/lib/presets';
import {
  calcBoardAverage,
  calcWeightedTotal,
  formatStep,
  getDisplayDecimals,
} from '@/lib/scoring';
import {
  downloadSnapshotJson,
  loadSnapshot,
  parseSnapshotJson,
  type Archive,
} from '@/lib/storage';
import type {
  DimensionKey,
  ListMode,
  ScoringSettings,
  ThemeMode,
  ViewMode,
} from '@/types/movie';
import type { MovieSearchResult } from '@/types/search';

export function App() {
  const [initial, setInitial] = useState<Archive>();
  const [error, setError] = useState('');
  useEffect(() => {
    let mounted = true;
    loadSnapshot().then(data => {
      if (mounted) setInitial(data);
    }).catch(reason => {
      if (mounted) setError(reason?.message || '浏览器存储不可用');
    });
    return () => { mounted = false; };
  }, []);
  if (initial) return <Workbench initial={initial} />;
  return (
    <main className="theme-light mode-best app-root min-h-screen flex items-center justify-center p-4 text-sm">
      <div
        className="w-full max-w-md rounded-lg px-6 py-8 text-center space-y-3"
        style={{
          backgroundColor: 'var(--cv-surface)',
          border: '1px solid var(--cv-border)',
          boxShadow: 'var(--cv-shadow)',
        }}
      >
        {error ? (
          <div role="alert" className="space-y-3">
            <p className="font-serif-display text-base font-bold" style={{ color: 'var(--cv-err)' }}>
              无法加载本地档案
            </p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--cv-muted)' }}>
              原始数据已保留。请检查浏览器存储权限后重试：{error}
            </p>
            <button
              type="button"
              className="cv-focus cv-btn-secondary px-3.5 py-1.5 rounded text-xs cursor-pointer"
              onClick={() => location.reload()}
            >
              重新加载
            </button>
          </div>
        ) : (
          <p className="text-xs tracking-wide" style={{ color: 'var(--cv-muted)' }}>
            正在读取年度档案…
          </p>
        )}
      </div>
    </main>
  );
}

function Workbench({ initial }: { initial: Archive }) {
  const { snapshot, setSnapshot, updateActiveSlots, restore, travel, canUndo, canRedo, status, retry } = useArchive(initial);
  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [pickerState, setPickerState] = useState<{
    open: boolean;
    slotIndex: number;
    initialTab: PickerInitialTab;
  }>({ open: false, slotIndex: 0, initialTab: 'search' });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  useEffect(() => {
    if (settingsOpen || aboutOpen || pickerState.open || viewMode !== 'edit') return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented || event.isComposing) return;
      if (event.target instanceof HTMLElement &&
        (event.target.matches('input, textarea, select') || event.target.isContentEditable)) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      travel(key === 'y' || event.shiftKey);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerState.open, settingsOpen, aboutOpen, travel, viewMode]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const years = useMemo(
    () =>
      Object.keys(snapshot.boards)
        .map(Number)
        .sort((a, b) => b - a),
    [snapshot.boards],
  );

  const activeBoard = snapshot.boards[snapshot.activeYear];
  const activeSlots = activeBoard[snapshot.activeMode];
  const filledCount = useMemo(
    () => activeSlots.filter((s) => s.movie !== null).length,
    [activeSlots],
  );
  const avgScore = useMemo(
    () => calcBoardAverage(activeSlots, snapshot.scoring.dimensions),
    [activeSlots, snapshot.scoring.dimensions],
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    updateActiveSlots((slots) => {
      const oldIndex = slots.findIndex((s) => s.slotId === active.id);
      const newIndex = slots.findIndex((s) => s.slotId === over.id);
      if (oldIndex < 0 || newIndex < 0) return slots;
      return arrayMove(slots, oldIndex, newIndex);
    });
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= activeSlots.length) return;
    updateActiveSlots((slots) => arrayMove(slots, index, target));
  };

  const handleClearSlot = (index: number) => {
    updateActiveSlots((slots) =>
      slots.map((slot, i) => (i === index ? { ...slot, movie: null } : slot)),
    );
    showToast(`已清空第 ${index + 1} 名`);
  };

  const handleScoreChange = (
    index: number,
    key: DimensionKey,
    value: number,
    group?: object,
  ) => {
    updateActiveSlots((slots) =>
      slots.map((slot, i) => {
        if (i !== index || !slot.movie || slot.movie.scores[key] === value) return slot;
        return {
          ...slot,
          movie: {
            ...slot.movie,
            scores: { ...slot.movie.scores, [key]: value },
          },
        };
      }),
      group,
    );
  };

  const handleReviewChange = (index: number, review: string, group: object) => {
    updateActiveSlots((slots) =>
      slots.map((slot, i) => {
        if (i !== index || !slot.movie) return slot;
        return { ...slot, movie: { ...slot.movie, review } };
      }),
      group,
    );
  };

  const handleSelectSearchResult = (result: MovieSearchResult) => {
    const idx = pickerState.slotIndex;
    const defaultBase = snapshot.activeMode === 'best' ? 8.0 : 3.0;
    updateActiveSlots((slots) =>
      slots.map((slot, i) => {
        if (i !== idx) return slot;
        const prev = slot.movie;
        return {
          ...slot,
          movie: {
            id: prev?.id ?? createId('mov'),
            source: result.source,
            externalId: result.externalId,
            title: result.title,
            originalTitle: result.originalTitle,
            year: result.year,
            director: result.director,
            genre: result.genre,
            posterUrl: result.posterUrl,
            review: prev?.review ?? '',
            scores: prev?.scores ?? createDefaultScores(defaultBase),
          },
        };
      }),
    );
    showToast(`已填入第 ${idx + 1} 名：${result.title}`);
  };

  const handleSubmitManual = (payload: {
    title: string;
    originalTitle: string;
    year: string;
    director: string;
    genre: string;
    posterUrl: string;
  }) => {
    const idx = pickerState.slotIndex;
    const defaultBase = snapshot.activeMode === 'best' ? 8.0 : 3.0;
    updateActiveSlots((slots) =>
      slots.map((slot, i) => {
        if (i !== idx) return slot;
        const prev = slot.movie;
        return {
          ...slot,
          movie: {
            id: prev?.id ?? createId('mov'),
            source: 'manual',
            title: payload.title,
            originalTitle: payload.originalTitle,
            year: payload.year,
            director: payload.director,
            genre: payload.genre,
            posterUrl: payload.posterUrl,
            review: prev?.review ?? '',
            scores: prev?.scores ?? createDefaultScores(defaultBase),
          },
        };
      }),
    );
    showToast(`已保存第 ${idx + 1} 名：${payload.title}`);
  };

  const handleSortByScore = () => {
    const dims = snapshot.scoring.dimensions;
    const mode = snapshot.activeMode;
    updateActiveSlots((slots) => {
      const filled = slots.filter((s) => s.movie !== null);
      const empties = slots.filter((s) => s.movie === null);
      filled.sort((a, b) => {
        const scoreA = calcWeightedTotal(a.movie!.scores, dims);
        const scoreB = calcWeightedTotal(b.movie!.scores, dims);
        return mode === 'best' ? scoreB - scoreA : scoreA - scoreB;
      });
      return [...filled, ...empties];
    });
    showToast(mode === 'best' ? '已按加权总分降序重排' : '已按加权总分升序重排');
  };

  const handleClearBoard = () => {
    if (filledCount === 0) return;
    const label = snapshot.activeMode === 'best' ? '年度十佳' : '年度十烂';
    if (!window.confirm(`确定清空 ${snapshot.activeYear} 年「${label}」的全部 ${filledCount} 部电影吗？`)) {
      return;
    }
    const prefix = `${snapshot.activeYear}-${snapshot.activeMode}`;
    updateActiveSlots(() => createEmptySlots(prefix));
    showToast(`已清空 ${snapshot.activeYear} 年${label}`);
  };

  const handleCreateYear = (year: number) => {
    setSnapshot((prev) => {
      if (prev.boards[year]) {
        return { ...prev, activeYear: year };
      }
      return {
        ...prev,
        activeYear: year,
        boards: {
          ...prev.boards,
          [year]: createEmptyYearBoard(year),
        },
      };
    });
    showToast(`已切换至 ${year} 年度榜单`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseSnapshotJson(text);
      restore(parsed);
      showToast('已载入备份数据');
    } catch (error) {
      showToast(`导入失败 · ${error instanceof Error ? error.message : '无法读取文件'}`);
    }
  };

  const backup = () => {
    try {
      downloadSnapshotJson(snapshot);
      showToast('已导出 JSON 备份');
    } catch (error) {
      showToast(`备份失败 · ${error instanceof Error ? error.message : '无法下载文件'}`);
    }
  };

  const handleApplySettings = (next: ScoringSettings) => {
    setSnapshot((prev) => ({ ...prev, scoring: next }));
    showToast(`已应用设置：步进 ±${formatStep(next.scoreStep)}`);
  };

  const themeClass = `${
    snapshot.theme === 'light' ? 'theme-light' : 'theme-dark'
  } ${snapshot.activeMode === 'best' ? 'mode-best' : 'mode-worst'}`;

  const dec = getDisplayDecimals(snapshot.scoring.scoreStep);
  const avgText = avgScore === null ? '--' : avgScore.toFixed(dec);
  const pickerSlot = activeSlots[pickerState.slotIndex];

  return (
    <div className={`app-root ${themeClass}`}>
      <TopBar
        years={years}
        activeYear={snapshot.activeYear}
        activeMode={snapshot.activeMode}
        viewMode={viewMode}
        theme={snapshot.theme}
        scoreStep={snapshot.scoring.scoreStep}
        onYearChange={(year) =>
          setSnapshot((prev) => ({ ...prev, activeYear: year }))
        }
        onCreateYear={handleCreateYear}
        onModeChange={(mode: ListMode) =>
          setSnapshot((prev) => ({ ...prev, activeMode: mode }))
        }
        onViewModeChange={setViewMode}
        onThemeChange={(theme: ThemeMode) =>
          setSnapshot((prev) => ({ ...prev, theme }))
        }
        onStepPreset={(step) => {
          setSnapshot((prev) => ({
            ...prev,
            scoring: { ...prev.scoring, scoreStep: step },
          }));
          showToast(`已切换评分步进为 ±${formatStep(step)}`);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      {(status === '保存冲突' || status === '保存失败') && (
        <div className="no-print max-w-[1040px] mx-auto px-3 sm:px-4 pt-3">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-md px-4 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--cv-surface)',
              border: '1px solid var(--cv-err)',
              borderLeftWidth: '3px',
              color: 'var(--cv-err)',
            }}
          >
            <span>
              {status === '保存冲突'
                ? '其他标签页已更新档案，已暂停保存。请下载本页副本后刷新页面。'
                : '保存失败，请检查浏览器存储空间后重试。'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                className="cv-focus cv-btn-secondary px-2.5 py-1 rounded cursor-pointer"
                onClick={backup}
              >
                下载本页副本
              </button>
              {status === '保存失败' && (
                <button
                  type="button"
                  className="cv-focus cv-btn-primary px-2.5 py-1 rounded cursor-pointer"
                  onClick={retry}
                >
                  重试保存
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      <main className="max-w-[1040px] mx-auto px-3 sm:px-4 py-6 sm:py-8">
        {viewMode === 'export' ? (
          <ExportBoardView
            key={`${snapshot.activeYear}-${snapshot.activeMode}-${snapshot.theme}-${snapshot.scoring.scoreStep}`}
            year={snapshot.activeYear}
            mode={snapshot.activeMode}
            theme={snapshot.theme}
            slots={activeSlots}
            dimensions={snapshot.scoring.dimensions}
            scoreStep={snapshot.scoring.scoreStep}
            onBackToEdit={() => setViewMode('edit')}
          />
        ) : (
          <div
            className="rounded-lg overflow-hidden"
            style={{
              backgroundColor: 'var(--cv-bg)',
              border: '1px solid var(--cv-border)',
              boxShadow: 'var(--cv-shadow)',
            }}
          >
            <BoardHeader
              year={snapshot.activeYear}
              mode={snapshot.activeMode}
              viewMode="edit"
              dimensions={snapshot.scoring.dimensions}
              scoreStep={snapshot.scoring.scoreStep}
              filledCount={filledCount}
              averageScore={avgScore}
              onSortByScore={handleSortByScore}
              onExportJson={backup}
              editorTools={
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color:
                        status === '保存冲突' || status === '保存失败'
                          ? 'var(--cv-err)'
                          : 'var(--cv-muted)',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          status === '已保存'
                            ? 'var(--cv-ok)'
                            : status === '保存中'
                              ? 'var(--cv-accent)'
                              : 'var(--cv-err)',
                      }}
                    />
                    <span role="status">{status}</span>
                  </span>
                  <div
                    className="inline-flex items-center rounded overflow-hidden"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                    }}
                  >
                    <button
                      type="button"
                      title="撤销 (Ctrl+Z)"
                      aria-label="撤销"
                      disabled={!canUndo}
                      className="cv-focus px-2 py-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-80 border-r"
                      style={{ borderColor: 'var(--cv-border)', color: 'var(--cv-text)' }}
                      onClick={() => travel(false)}
                    >
                      <Undo2 size={14} />
                    </button>
                    <button
                      type="button"
                      title="重做 (Ctrl+Y)"
                      aria-label="重做"
                      disabled={!canRedo}
                      className="cv-focus px-2 py-1 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-80"
                      style={{ color: 'var(--cv-text)' }}
                      onClick={() => travel(true)}
                    >
                      <Redo2 size={14} />
                    </button>
                  </div>
                </div>
              }
              onImportJson={handleImportJson}
              onClearBoard={handleClearBoard}
              onOpenSettings={() => setSettingsOpen(true)}
              onSwitchExport={() => setViewMode('export')}
            />

            <div className="p-4 sm:p-5 space-y-3.5">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={activeSlots.map((s) => s.slotId)}
                  strategy={verticalListSortingStrategy}
                >
                  {activeSlots.map((slot, index) =>
                    slot.movie ? (
                      <MovieRankRow
                        key={slot.slotId}
                        slot={slot}
                        rank={index + 1}
                        canMoveUp={index > 0}
                        canMoveDown={index < activeSlots.length - 1}
                        dimensions={snapshot.scoring.dimensions}
                        scoreStep={snapshot.scoring.scoreStep}
                        theme={snapshot.theme}
                        mode={snapshot.activeMode}
                        onMove={(dir) => handleMove(index, dir)}
                        onClear={() => handleClearSlot(index)}
                        onPickPoster={() =>
                          setPickerState({
                            open: true,
                            slotIndex: index,
                            initialTab: 'search',
                          })
                        }
                        onReviewChange={(review, group) =>
                          handleReviewChange(index, review, group)
                        }
                        onScoreChange={(key, value, group) =>
                          handleScoreChange(index, key, value, group)
                        }
                      />
                    ) : (
                      <EmptyRankSlot
                        key={slot.slotId}
                        slot={slot}
                        rank={index + 1}
                        onOpenSearch={() =>
                          setPickerState({
                            open: true,
                            slotIndex: index,
                            initialTab: 'search',
                          })
                        }
                        onOpenManual={() =>
                          setPickerState({
                            open: true,
                            slotIndex: index,
                            initialTab: 'manual',
                          })
                        }
                      />
                    ),
                  )}
                </SortableContext>
              </DndContext>
            </div>

            <footer
              className="px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs border-t"
              style={{
                backgroundColor: 'var(--cv-surface)',
                borderColor: 'var(--cv-border)',
                color: 'var(--cv-muted)',
              }}
            >
              <span>
                在雷达图上直接拖动顶点、点击轴线或点击分值数字打分；悬停维度名查看口径释义。
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  已录{' '}
                  <strong className="tnum" style={{ color: 'var(--cv-text)' }}>
                    {filledCount} / 10
                  </strong>{' '}
                  部 · 均分{' '}
                  <strong
                    className="tnum"
                    style={{ color: 'var(--cv-accent-text)' }}
                  >
                    {avgText}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setAboutOpen(true)}
                  className="cv-focus rounded px-1.5 py-0.5 underline underline-offset-2 cursor-pointer hover:opacity-80 whitespace-nowrap"
                  style={{ color: 'var(--cv-muted)' }}
                >
                  数据来源 · TMDB
                </button>
              </div>
            </footer>
          </div>
        )}
      </main>

      <ScoringSettingsModal
        open={settingsOpen}
        settings={snapshot.scoring}
        theme={snapshot.theme}
        mode={snapshot.activeMode}
        onClose={() => setSettingsOpen(false)}
        onApply={handleApplySettings}
      />

      <AboutModal
        open={aboutOpen}
        theme={snapshot.theme}
        mode={snapshot.activeMode}
        onClose={() => setAboutOpen(false)}
      />

      <MoviePickerModal
        open={pickerState.open}
        rank={pickerState.slotIndex + 1}
        initialTab={pickerState.initialTab}
        existingMovie={pickerSlot?.movie ?? null}
        theme={snapshot.theme}
        mode={snapshot.activeMode}
        onClose={() => setPickerState((prev) => ({ ...prev, open: false }))}
        onSelectResult={handleSelectSearchResult}
        onSubmitManual={handleSubmitManual}
      />

      {toast && (
        <div
          role="status" className="no-print pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-md text-xs shadow-lg"
          style={{
            backgroundColor: 'var(--cv-text)',
            color: 'var(--cv-surface)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
