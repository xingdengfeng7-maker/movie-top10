import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppStateSnapshot, RankSlot } from '@/types/movie';
import { ConflictError, saveSnapshot, type Archive } from './storage';

type History = { past: RankSlot[][]; future: RankSlot[][]; group?: object };
type Editor = { snapshot: AppStateSnapshot; histories: Record<string, History> };
type Status = '保存中' | '已保存' | '保存失败' | '保存冲突';

function keyOf(snapshot: AppStateSnapshot) {
  return `${snapshot.activeYear}-${snapshot.activeMode}`;
}

function changeSlots(editor: Editor, slots: RankSlot[], history: History, updatedAt: string) {
  const { snapshot, histories } = editor;
  const { boards, activeYear, activeMode } = snapshot;
  return {
    snapshot: {
      ...snapshot,
      boards: {
        ...boards,
        [activeYear]: { ...boards[activeYear], [activeMode]: slots, updatedAt },
      },
    },
    histories: { ...histories, [keyOf(snapshot)]: history },
  };
}

export function useArchive(initial: Archive) {
  const [{ snapshot, histories }, setEditor] = useState<Editor>({ snapshot: initial.snapshot, histories: {} });
  const history = histories[keyOf(snapshot)];
  const setSnapshot = (apply: (prev: AppStateSnapshot) => AppStateSnapshot) =>
    setEditor(prev => ({ ...prev, snapshot: apply(prev.snapshot) }));
  const restore = (next: AppStateSnapshot) => setEditor({ snapshot: next, histories: {} });

  const updateActiveSlots = (apply: (prev: RankSlot[]) => RankSlot[], group?: object) => {
    const now = new Date().toISOString();
    setEditor(prev => {
      const data = prev.snapshot;
      const current = data.boards[data.activeYear][data.activeMode];
      const next = apply(current);
      if (next.every((slot, i) => slot === current[i])) return prev;
      const stack = prev.histories[keyOf(data)];
      const past = group && group === stack?.group
        ? stack.past : [...(stack?.past ?? []).slice(-29), current];
      return changeSlots(prev, next, { past, future: [], group }, now);
    });
  };

  const travel = useCallback((redo: boolean) => {
    const now = new Date().toISOString();
    setEditor(prev => {
      const data = prev.snapshot;
      const stack = prev.histories[keyOf(data)];
      const target = (redo ? stack?.future : stack?.past)?.at(-1);
      if (!target) return prev;
      const current = data.boards[data.activeYear][data.activeMode];
      return changeSlots(prev, target, {
        past: redo ? [...stack.past, current] : stack.past.slice(0, -1),
        future: redo ? stack.future.slice(0, -1) : [...stack.future, current],
      }, now);
    });
  }, []);

  // 新编辑首次渲染时，写入 effect 可能尚未运行。只为已提交的那份快照显示“已保存”。
  const [writeState, setWriteState] = useState<AppStateSnapshot | Exclude<Status, '已保存'>>(initial.snapshot);
  const status: Status = typeof writeState === 'string' ? writeState
    : writeState === snapshot ? '已保存' : '保存中';
  const saved = useRef(initial);
  const pending = useRef<AppStateSnapshot | null>(null);
  const writing = useRef(false);
  const blocked = useRef(false);

  // 单写者，只合并尚未开始的写入，避免拖动和连续输入导致旧状态回写。
  const persist = useCallback(async (next: AppStateSnapshot) => {
    if (blocked.current || next === saved.current.snapshot) return;
    pending.current = next;
    if (writing.current) return;
    writing.current = true;
    setWriteState('保存中');
    try {
      while (pending.current) {
        const target: AppStateSnapshot = pending.current;
        pending.current = null;
        const revision = saved.current.revision;
        await saveSnapshot(target, revision);
        saved.current = { snapshot: target, revision: revision + 1 };
      }
      setWriteState(saved.current.snapshot);
    } catch (error) {
      blocked.current = error instanceof ConflictError;
      setWriteState(blocked.current ? '保存冲突' : '保存失败');
    } finally {
      writing.current = false;
    }
  }, []);
  useEffect(() => { void persist(snapshot); }, [persist, snapshot]);
  useEffect(() => {
    if (status === '已保存') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  return {
    snapshot, setSnapshot, restore, updateActiveSlots, travel, status,
    canUndo: !!history?.past.length, canRedo: !!history?.future.length,
    retry: () => void persist(snapshot),
  };
}
