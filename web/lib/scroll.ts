/** True when the viewport is within `threshold` px of the bottom of the scroll container. */
export function isNearBottom(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
  threshold = 80,
): boolean {
  return scrollHeight - scrollTop - clientHeight <= threshold;
}

/**
 * Where to scroll while a reply arrives: down with the new content, but only until the user's own message
 * reaches the top. The answer then stays in view, however long the list under it gets.
 */
export function followTo(messageTop: number, clientHeight: number, scrollHeight: number, gap = 16): number {
  return Math.max(0, Math.min(scrollHeight - clientHeight, messageTop - gap));
}
