/** Where a rendered backdrop lives. In development the dev server hands out docs/art at /art/; the build sits in
    docs/play, next to it. A build that carries its own pictures sets VITE_ART_BASE (for example ./art/). */
export const artUrl = (file: string): string => (import.meta.env.DEV ? '/art/' + file : new URL((import.meta.env.VITE_ART_BASE || '../art/') + file, document.baseURI).href);

const cache = new Map<string, Promise<HTMLImageElement>>();
export function loadArt(file: string): Promise<HTMLImageElement> {
  let p = cache.get(file);
  if (!p) {
    p = new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => fail(new Error('could not load art/' + file)); im.src = artUrl(file); });
    cache.set(file, p);
  }
  return p;
}
