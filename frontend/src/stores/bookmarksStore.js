import { create } from 'zustand';
import { userService } from '@/services/userService.js';
import { useToastStore } from './toastStore.js';
import { useUserStore } from './userStore.js';
import { TOAST_MESSAGES } from '@/utils';

function getInitialSet(key) {
	try {
		const saved = localStorage.getItem(key);
		const ids = saved ? JSON.parse(saved) : [];
		return new Set(Array.isArray(ids) ? ids : []);
	} catch {
		return new Set();
	}
}

function persistLocalSet(key, ids) {
	try {
		localStorage.setItem(key, JSON.stringify(Array.from(ids)));
	} catch {
		// Keep the in-memory state usable when browser storage is unavailable.
	}
}

function normalizeArticle(article) {
	return {
		...article,
		summary: article.summary ?? article.description,
		imageUrl: article.imageUrl ?? article.image_url,
	};
}

function showRequestError(error) {
	const message =
		error?.response?.data?.error || 'Não foi possível sincronizar seus dados.';
	useToastStore.getState().showToastNotification(message, 'error', '⚠️');
}

let syncEpoch = 0;

export const useBookmarksStore = create((set, get) => ({
	readArticleIds: getInitialSet('nn_read_ids'),
	bookmarkedArticleIds: getInitialSet('nn_bookmark_ids'),
	bookmarkedArticles: [],
	isSyncing: false,

	syncUserData: async (userId) => {
		const epoch = ++syncEpoch;
		set({
			readArticleIds: new Set(),
			bookmarkedArticleIds: new Set(),
			bookmarkedArticles: [],
			isSyncing: true,
		});

		try {
			const [bookmarksRes, readsRes] = await Promise.all([
				userService.getBookmarks(),
				userService.getReadArticles(),
			]);
			if (epoch !== syncEpoch || useUserStore.getState().user?.id !== userId)
				return;

			set({
				bookmarkedArticleIds: new Set(bookmarksRes.data.ids),
				bookmarkedArticles: bookmarksRes.data.articles.map(normalizeArticle),
				readArticleIds: new Set(readsRes.data.ids),
				isSyncing: false,
			});
		} catch (error) {
			if (epoch === syncEpoch) {
				set({ isSyncing: false });
				showRequestError(error);
			}
		}
	},

	markArticleAsRead: async (articleId) => {
		const user = useUserStore.getState().user;
		if (user) {
			try {
				await userService.markArticleAsRead(articleId);
				if (useUserStore.getState().user?.id !== user.id) return;
				set((state) => ({
					readArticleIds: new Set([...state.readArticleIds, articleId]),
				}));
			} catch (error) {
				showRequestError(error);
			}
			return;
		}

		set((state) => {
			const nextSet = new Set([...state.readArticleIds, articleId]);
			persistLocalSet('nn_read_ids', nextSet);
			return { readArticleIds: nextSet };
		});
	},

	toggleArticleBookmark: async (articleId, article) => {
		const user = useUserStore.getState().user;
		const wasBookmarked = get().bookmarkedArticleIds.has(articleId);

		if (user) {
			try {
				if (wasBookmarked) {
					await userService.removeBookmark(articleId);
					if (useUserStore.getState().user?.id !== user.id) return;
					set((state) => ({
						bookmarkedArticleIds: new Set(
							[...state.bookmarkedArticleIds].filter((id) => id !== articleId),
						),
						bookmarkedArticles: state.bookmarkedArticles.filter(
							(article) => article.id !== articleId,
						),
					}));
				} else {
					await userService.addBookmark(articleId);
					if (useUserStore.getState().user?.id !== user.id) return;
					set((state) => ({
						bookmarkedArticleIds: new Set([
							...state.bookmarkedArticleIds,
							articleId,
						]),
						bookmarkedArticles: article
							? [normalizeArticle(article), ...state.bookmarkedArticles]
							: state.bookmarkedArticles,
					}));
				}
			} catch (error) {
				showRequestError(error);
				return;
			}
		} else {
			set((state) => {
				const nextSet = new Set(state.bookmarkedArticleIds);
				if (wasBookmarked) nextSet.delete(articleId);
				else nextSet.add(articleId);
				persistLocalSet('nn_bookmark_ids', nextSet);
				return { bookmarkedArticleIds: nextSet };
			});
		}

		const toastConfig = wasBookmarked
			? TOAST_MESSAGES.BOOKMARK_REMOVED
			: TOAST_MESSAGES.BOOKMARK_ADDED;
		useToastStore
			.getState()
			.showToastNotification(
				toastConfig.message,
				toastConfig.type,
				toastConfig.icon,
			);
	},
}));

useUserStore.subscribe((state, previousState) => {
	const userId = state.user?.id ?? null;
	const previousUserId = previousState.user?.id ?? null;
	if (userId === previousUserId) return;

	if (userId) {
		useBookmarksStore.getState().syncUserData(userId);
		return;
	}

	syncEpoch += 1;
	useBookmarksStore.setState({
		readArticleIds: getInitialSet('nn_read_ids'),
		bookmarkedArticleIds: getInitialSet('nn_bookmark_ids'),
		bookmarkedArticles: [],
		isSyncing: false,
	});
});
