import { create } from 'zustand';
import { userService } from '@/services/userService.js';
import { useToastStore } from './toastStore.js';
import { useUserStore } from './userStore.js';
import { TOAST_MESSAGES } from '@/utils';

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
	readArticleIds: new Set(),
	bookmarkedArticleIds: new Set(),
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
		if (!user) return;

		try {
			await userService.markArticleAsRead(articleId);
			if (useUserStore.getState().user?.id !== user.id) return;
			set((state) => ({
				readArticleIds: new Set([...state.readArticleIds, articleId]),
			}));
		} catch (error) {
			showRequestError(error);
		}
	},

	toggleArticleBookmark: async (articleId, article) => {
		const user = useUserStore.getState().user;
		if (!user) return;
		const wasBookmarked = get().bookmarkedArticleIds.has(articleId);

		try {
			if (wasBookmarked) {
				await userService.removeBookmark(articleId);
				if (useUserStore.getState().user?.id !== user.id) return;
				set((state) => ({
					bookmarkedArticleIds: new Set(
						[...state.bookmarkedArticleIds].filter((id) => id !== articleId),
					),
					bookmarkedArticles: state.bookmarkedArticles.filter(
						(savedArticle) => savedArticle.id !== articleId,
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
		readArticleIds: new Set(),
		bookmarkedArticleIds: new Set(),
		bookmarkedArticles: [],
		isSyncing: false,
	});
});
