export function chooseMatchingCategory(
  current: string,
  categories: readonly { code: string }[],
  counts: Readonly<Record<string, number>>,
): string {
  if ((counts[current] || 0) > 0) return current;
  return categories.find(category => (counts[category.code] || 0) > 0)?.code || current;
}
