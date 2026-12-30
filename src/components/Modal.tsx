import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { visibleArea, watchViewport } from '@/lib/viewport';

interface Props {
  titleId: string;
  themeClass: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ titleId, themeClass, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    const resize = () => {
      const { width, height, left, top } = visibleArea();
      Object.assign(dialog.style, {
        width: width + 'px', height: height + 'px', left: left + 'px', top: top + 'px',
      });
      dialog.toggleAttribute('data-compact', height < 420);
      dialog.toggleAttribute('data-short', height < 240);
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.closest('dialog') === dialog) {
        active.scrollIntoView({ block: 'nearest' });
      }
    };
    resize();
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[type=search]')?.focus();
    const stop = watchViewport(resize);
    return () => {
      stop();
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal-backdrop ${themeClass}`}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') {
          event.stopPropagation();
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key !== 'Tab') return;
        event.stopPropagation();
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, [tabindex]',
        )).filter(el => el.closest('dialog') === ref.current && el.tabIndex >= 0 &&
          !el.matches(':disabled') && el.getClientRects().length);
        const first = controls[0];
        const last = controls.at(-1);
        if (event.target === event.currentTarget || event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
    >
      {children}
    </dialog>
  );
}
