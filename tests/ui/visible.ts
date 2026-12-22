/** `[hidden]` altında kalmayan metin. */
export function visibleText(root: Element): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement!.closest('[hidden]')) out.push(walker.currentNode.textContent!);
  return out.join(' ');
}
