// Measure with the node's font, and wrap only between words (including Vietnamese syllables).
export function wrapCourseLabel(
  name: string,
  maxWidth: number,
  measure: (text: string) => number,
  maxLines = 2,
): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  while (words.length && lines.length < maxLines) {
    let line = '';
    while (words.length) {
      const candidate = line ? `${line} ${words[0]}` : words[0];
      if (measure(candidate) > maxWidth) break;
      line = candidate;
      words.shift();
    }
    if (words.length && (lines.length === maxLines - 1 || !line)) {
      // Leave room for an ellipsis without cutting through a word.
      const visible = line.split(' ').filter(Boolean);
      while (visible.length && measure(`${visible.join(' ')}…`) > maxWidth)
        visible.pop();
      lines.push(`${visible.join(' ')}…`);
      break;
    }
    lines.push(line);
  }
  return lines.join('\n');
}
