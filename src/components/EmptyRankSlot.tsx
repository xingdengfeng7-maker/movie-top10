import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Search, Upload } from 'lucide-react';
import type { RankSlot } from '@/types/movie';

interface EmptyRankSlotProps {
  slot: RankSlot;
  rank: number;
  onOpenSearch: () => void;
  onOpenManual: () => void;
}

export function EmptyRankSlot({
  slot,
  rank,
  onOpenSearch,
  onOpenManual,
}: EmptyRankSlotProps) {
  const { setNodeRef, transform, transition, isOver } = useSortable({
    id: slot.slotId,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    backgroundColor: 'var(--cv-surface)',
    border: isOver
      ? '1px dashed var(--cv-accent)'
      : '1px dashed var(--cv-border-strong)',
  };

  const rankLabel = String(rank).padStart(2, '0');

  return (
    <article ref={setNodeRef} style={style} className="rounded-md px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3.5 shrink-0">
          <span
            className="font-serif-display tnum text-3xl font-bold leading-none select-none w-10"
            style={{ color: 'var(--cv-border-strong)' }}
          >
            {rankLabel}
          </span>
          <button
            type="button"
            onClick={onOpenSearch}
            title="点击填入电影（默认检索）"
            aria-label={`为第 ${rank} 名填入电影`}
            className="cv-focus w-[46px] poster-frame flex items-center justify-center text-xs cursor-pointer hover:opacity-80"
            style={{
              color: 'var(--cv-faint)',
              borderStyle: 'dashed',
            }}
          >
            2:3
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="cv-focus flex-1 min-w-[200px] text-left rounded py-0.5 cursor-pointer hover:opacity-80"
        >
          <span className="block text-sm font-medium" style={{ color: 'var(--cv-text)' }}>
            第 {rank} 名待填入电影
          </span>
          <span className="block text-xs mt-0.5" style={{ color: 'var(--cv-faint)' }}>
            可检索片目或手动上传 2:3 海报；导出长图时自动隐藏空位
          </span>
        </button>

        <div className="flex items-center gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="cv-focus cv-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            检索电影
          </button>
          <button
            type="button"
            onClick={onOpenManual}
            className="cv-focus cv-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            手动录入
          </button>
        </div>
      </div>
    </article>
  );
}
