import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userService } from '@/services/userService.js';
import { useBookmarksStore } from '@/stores/bookmarksStore.js';
import { useUserStore } from '@/stores/userStore.js';

describe('useBookmarksStore visitor access', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    useUserStore.setState({ user: null });
    useBookmarksStore.setState({
      readArticleIds: new Set(),
      bookmarkedArticleIds: new Set(),
      bookmarkedArticles: [],
    });
    vi.spyOn(userService, 'markArticleAsRead').mockResolvedValue({});
    vi.spyOn(userService, 'addBookmark').mockResolvedValue({});
  });

  it('does not save reading history for visitors', async () => {
    await useBookmarksStore.getState().markArticleAsRead('article-1');

    expect(userService.markArticleAsRead).not.toHaveBeenCalled();
    expect(useBookmarksStore.getState().readArticleIds.size).toBe(0);
  });

  it('does not save bookmarks for visitors', async () => {
    await useBookmarksStore
      .getState()
      .toggleArticleBookmark('article-1', { id: 'article-1', title: 'News' });

    expect(userService.addBookmark).not.toHaveBeenCalled();
    expect(useBookmarksStore.getState().bookmarkedArticleIds.size).toBe(0);
    expect(useBookmarksStore.getState().bookmarkedArticles).toEqual([]);
  });
});
