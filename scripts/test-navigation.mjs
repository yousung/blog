import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { relatedPosts, adjacentPosts } from '../src/lib/posts.ts';

const post = (slug, dir, date, tags, status = 'published') => ({ id: `${dir}/${slug}`, data: { slug, date: new Date(date), tags, status, title: slug } });
const current = post('current', 'engineering', '2025-01-02', ['a', 'b']);
const previous = post('previous', 'legacy', '2025-01-01', ['a']);
const next = post('next', 'engineering', '2025-01-03', ['a']);
const best = post('best', 'life', '2025-01-04', ['a', 'b']);
const draft = post('draft', 'engineering', '2025-01-05', ['a', 'b'], 'draft');
const unrelated = post('unrelated', 'life', '2025-01-05', ['z']);
const all = [current, previous, next, best, draft, unrelated];
assert.deepEqual(relatedPosts(current, all).map(p => p.data.slug), ['best', 'next', 'previous']);
assert.deepEqual(adjacentPosts(current, all), { previous, next });
assert.deepEqual(relatedPosts(unrelated, all), []);
assert.deepEqual(adjacentPosts(post('solo', 'money', '2025-01-01', ['x']), all), {});

const notFound = await readFile('dist/404.html', 'utf8');
assert.match(notFound, /요청한 페이지를 찾을 수 없습니다/);
assert.match(notFound, /action="\/search\/"/);
assert.doesNotMatch(notFound, /location\.replace|http-equiv="refresh"/i);
const slugs = await readdir('dist/posts');
let navigationCount = 0;
for (const slug of slugs) {
  const html = await readFile(`dist/posts/${slug}/index.html`, 'utf8');
  const navigation = html.match(/<nav aria-label="글 탐색"[\s\S]*?<\/nav>/)?.[0];
  if (!navigation) continue;
  navigationCount++;
  for (const [, target] of navigation.matchAll(/href="\/posts\/([^/]+)\/"/g)) {
    assert.notEqual(target, slug);
    await access(`dist/posts/${target}/index.html`);
  }
}
assert.ok(navigationCount > 0);
console.log(`Navigation tests passed; checked ${navigationCount} published pages and their targets.`);
