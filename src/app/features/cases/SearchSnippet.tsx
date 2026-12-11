/** FTS snippets use bracket delimiters; React renders every segment as text. */
export function SearchSnippet({ excerpt }: { excerpt: string }) {
  let offset = 0;
  const segments = excerpt.split(/(\[[^\]]+\])/g).filter(Boolean).map((segment) => {
    const position = offset;
    offset += segment.length;
    return { position, segment };
  });
  return <>{segments.map(({ position, segment }) =>
    segment.startsWith('[') && segment.endsWith(']')
      ? <mark key={position}>{segment.slice(1, -1)}</mark>
      : <span key={position} className="industrial-text-fragment">{segment}</span>)}</>;
}
