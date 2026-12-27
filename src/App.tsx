import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  saveSnapshot,
} from '@/lib/storage';
import type {
  AppStateSnapshot,
  DimensionKey,
  ListMode,
  RankSlot,
  ScoringSettings,
  ThemeMode,
  ViewMode,
} from '@/types/movie';
import type { MovieSearchResult } from '@/types/search';

export function App() {
  const [snapshot, setSnapshot] = useState<AppStateSnapshot>(() =>
    loadSnapshot(),
  );
  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [settingsOpen, setSettingsOpen] = useState(false);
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
    }, 2400);
  }, []);

  useEffect(() => {
    saveSnapshot(snapshot);
  }, [snapshot]);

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

  const updateActiveSlots = useCallback(
    (updater: (prev: RankSlot[]) => RankSlot[]) => {
      setSnapshot((prev) => {
        const board = prev.boards[prev.activeYear];
        const nextSlots = updater(board[prev.activeMode]);
        return {
          ...prev,
          boards: {
            ...prev.boards,
            [prev.activeYear]: {
              ...board,
              [prev.activeMode]: nextSlots,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [],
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
  ) => {
    updateActiveSlots((slots) =>
      slots.map((slot, i) => {
        if (i !== index || !slot.movie) return slot;
        return {
          ...slot,
          movie: {
            ...slot.movie,
            scores: { ...slot.movie.scores, [key]: value },
          },
        };
      }),
    );
  };

  const handleReviewChange = (index: number, review: string) => {
    updateActiveSlots((slots) =>
      slots.map((slot, i) => {
        if (i !== index || !slot.movie) return slot;
        return { ...slot, movie: { ...slot.movie, review } };
      }),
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
      if (!parsed) {
        showToast('导入失败：JSON 格式或权重配置无效');
        return;
      }
      setSnapshot(parsed);
      showToast('已恢复备份数据');
    } catch {
      showToast('读取备份文件失败');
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
      />

      <main className="max-w-[1040px] mx-auto px-3 sm:px-4 py-6 sm:py-8">
        {viewMode === 'export' ? (
          <ExportBoardView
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
              onExportJson={() => {
                downloadSnapshotJson(snapshot);
                showToast('已导出 JSON 备份');
              }}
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
                        onReviewChange={(review) =>
                          handleReviewChange(index, review)
                        }
                        onScoreChange={(key, value) =>
                          handleScoreChange(index, key, value)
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
          className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-md text-xs shadow-lg"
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
