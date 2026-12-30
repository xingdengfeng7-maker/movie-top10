import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AppStateSnapshot, RankSlot } from '@/types/movie';
import { ConflictError, saveCheckpoint, saveSnapshot, type Archive } from './storage';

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
  const importing = useRef(false);
  const [restoring, setRestoring] = useState(false);
  const setSnapshot = (apply: (prev: AppStateSnapshot) => AppStateSnapshot) => {
    if (!importing.current) setEditor(prev => ({ ...prev, snapshot: apply(prev.snapshot) }));
  };

  const updateActiveSlots = (apply: (prev: RankSlot[]) => RankSlot[], group?: object) => {
    if (importing.current) return;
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
    if (importing.current) return;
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
  const latest = useRef(initial.snapshot);
  const writing = useRef<Promise<void> | null>(null);
  const queued = useRef(false);
  const blocked = useRef(false);
  const checkpointAt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const burstStart = useRef(0);

  const drain = useCallback(async () => {
    // 新快照已显示“保存中”。避免在 pointerup 中触发多余渲染、打断拖动结束监听。
    setWriteState(prev => prev === '保存失败' ? '保存中' : prev);
    try {
      while (queued.current && latest.current !== saved.current.snapshot) {
        queued.current = false;
        const target = latest.current;
        saved.current = await saveSnapshot(target, saved.current.revision, 'edit');
        if (Date.now() - checkpointAt.current >= 300_000) {
          checkpointAt.current = Date.now();
          void saveCheckpoint(saved.current).catch(() => {
            // 副本空间不足时保留上一份，稍后编辑时再尝试。
          });
        }
      }
      setWriteState(saved.current.snapshot);
    } catch (error) {
      blocked.current = error instanceof ConflictError;
      setWriteState(blocked.current ? '保存冲突' : '保存失败');
    } finally {
      writing.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    burstStart.current = 0;
    if (blocked.current || latest.current === saved.current.snapshot) return;
    queued.current = true;
    writing.current ??= drain();
    return writing.current;
  }, [drain]);

  const grouped = !!history?.group;
  useLayoutEffect(() => {
    latest.current = snapshot;
    if (snapshot === saved.current.snapshot || blocked.current) return;
    if (!grouped) {
      void flush();
      return;
    }
    // 连续输入或拖动在停顿后保存，持续编辑也至多等待 2 秒。
    burstStart.current ||= Date.now();
    const delay = Math.min(300, 2000 - (Date.now() - burstStart.current));
    timer.current = window.setTimeout(flush, delay);
    return () => window.clearTimeout(timer.current);
  }, [snapshot, grouped, flush]);

  useEffect(() => {
    const save = () => { if (timer.current !== undefined) void flush(); };
    const onHidden = () => { if (document.hidden) save(); };
    window.addEventListener('blur', save, true);
    window.addEventListener('pointerup', save);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('blur', save, true);
      window.removeEventListener('pointerup', save);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [flush]);

  useEffect(() => {
    if (status === '已保存' && !restoring) return;
    const warn = (event: BeforeUnloadEvent) => { void flush(); event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status, restoring, flush]);

  const restore = async (prepare: () => Promise<AppStateSnapshot | null>) => {
    if (importing.current) return false;
    importing.current = true;
    setRestoring(true);
    try {
      await flush();
      if (blocked.current) throw new ConflictError();
      if (saved.current.snapshot !== snapshot) throw new Error('当前编辑尚未保存，请重试保存后再导入');
      const next = await prepare();
      if (!next) return false;
      if (latest.current !== snapshot) throw new Error('档案已变化，请重新导入');
      saved.current = await saveSnapshot(next, saved.current.revision, 'import');
      latest.current = next;
      checkpointAt.current = 0;
      setWriteState(next);
      setEditor({ snapshot: next, histories: {} });
      return true;
    } catch (error) {
      if (error instanceof ConflictError) {
        blocked.current = true;
        setWriteState('保存冲突');
      }
      throw error;
    } finally {
      importing.current = false;
      setRestoring(false);
    }
  };

  return {
    snapshot, setSnapshot, restore, restoring, updateActiveSlots, travel, status,
    canUndo: !!history?.past.length, canRedo: !!history?.future.length,
    retry: () => void flush(),
  };
}
