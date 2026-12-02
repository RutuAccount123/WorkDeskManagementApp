/**
 * Clicking anywhere on a date or time box opens its picker (by default browsers open it only from the small icon),
 * so a pre-filled time such as 18:30 is easy to change. Typing in the box still works.
 */
export function openPickerOnClick(root = document) {
  const onClick = (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input.type !== 'time' && input.type !== 'date') return;
    if (input.disabled || input.readOnly || typeof input.showPicker !== 'function') return;
    try { input.showPicker(); } catch { /* not allowed here (e.g. inside a cross-origin frame): keep the normal behaviour */ }
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
