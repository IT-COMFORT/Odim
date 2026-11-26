/** "Diyor Karimov" -> "DK"; already-short values like "DK" are kept as they are. */
export function getInitials(value: string | undefined | null): string {
  const v = (value || '').trim();
  if (!v) return '?';
  const words = v.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
