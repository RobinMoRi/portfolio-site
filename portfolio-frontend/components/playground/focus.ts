/**
 * Clicking the terminal puts the cursor back in its input, but not when the
 * visitor has just selected text: moving focus would drop the selection, and
 * then nothing could be copied.
 */
export function keepFocusUnlessSelecting(input: HTMLInputElement | null) {
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.toString().length > 0) return;
  input?.focus({ preventScroll: true });
}
