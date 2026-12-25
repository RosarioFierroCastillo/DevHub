/** Follows the pointer until it is released, reporting the distance in page units */
export function startDrag(e: PointerEvent, scale: number, onMove: (dx: number, dy: number) => void, onEnd?: () => void): void {
  if (e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  const move = (ev: PointerEvent) => {
    if (ev.pointerId === e.pointerId) onMove((ev.clientX - e.clientX) / scale, (ev.clientY - e.clientY) / scale);
  };
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    onEnd?.();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}
