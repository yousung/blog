import type { CollectionEntry } from 'astro:content';

export type BlogPost = CollectionEntry<'posts'>;

export function getPostDirectory(post: BlogPost): string {
  const fp = (post as unknown as { filePath?: string }).filePath;
  if (fp) {
    const match = fp.match(/\/content\/posts\/([^/]+)\//);
    if (match?.[1]) return match[1];
  }
  return post.id.split('/')[0] ?? 'unknown';
}

export function isPublishedPost(post: BlogPost): boolean {
  return post.data.status === 'published';
}

export function sortPostsByNewest(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function getPublishedPosts(posts: BlogPost[]): BlogPost[] {
  return sortPostsByNewest(posts.filter(isPublishedPost));
}

function category(post: BlogPost): string {
  const directory = getPostDirectory(post);
  return directory === 'legacy' ? 'engineering' : directory;
}

function chronological(a: BlogPost, b: BlogPost): number {
  return a.data.date.getTime() - b.data.date.getTime() || a.data.slug.localeCompare(b.data.slug);
}

export function relatedPosts(post: BlogPost, all: BlogPost[], limit = 4): BlogPost[] {
  const tags = new Set(post.data.tags);
  return all.filter((other) => isPublishedPost(other) && other.data.slug !== post.data.slug)
    .map((other) => ({ other, score: new Set(other.data.tags.filter((tag) => tags.has(tag))).size }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score ||
      Number(category(b.other) === category(post)) - Number(category(a.other) === category(post)) ||
      -chronological(a.other, b.other))
    .slice(0, limit).map(({ other }) => other);
}

export function adjacentPosts(post: BlogPost, all: BlogPost[]): { previous?: BlogPost; next?: BlogPost } {
  const posts = all.filter((other) => isPublishedPost(other) && category(other) === category(post)).sort(chronological);
  const index = posts.findIndex((other) => other.data.slug === post.data.slug);
  return index < 0 ? {} : { previous: posts[index - 1], next: posts[index + 1] };
}
