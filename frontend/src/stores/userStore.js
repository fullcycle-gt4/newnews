import { create } from 'zustand';
import { userService } from '@/services/userService.js';

/**
 * Global user store (Zustand).
 * Manages authentication state, user profile data, and notifications.
 *
 * State:
 * - user: null means guest visitor; object means authenticated user
 * - isLoadingUser: true while the profile fetch is in progress
 * - notifications: list of unread notification objects
 */
let sessionEpoch = 0;

export const useUserStore = create((set) => ({
  // null = guest visitor, object = authenticated user
  user: null,

  // True while user profile is being fetched
  isLoadingUser: false,

  // False until the initial session check has completed
  hasHydrated: false,

  // List of unread notification objects
  notifications: [],

  /**
   * Hydrates authenticated user state from backend HttpOnly session cookie.
   */
  hydrateUser: async () => {
    const epoch = ++sessionEpoch;
    set({ isLoadingUser: true });
    try {
      const res = await userService.getMe();
      if (epoch === sessionEpoch) {
        set({ user: res?.data?.user ?? null, hasHydrated: true });
      }
    } catch {
      if (epoch === sessionEpoch) {
        set({ user: null, hasHydrated: true });
      }
    } finally {
      if (epoch === sessionEpoch) {
        set({ isLoadingUser: false });
      }
    }
  },

  /**
   * Sets the authenticated user in the store after successful login
   * @param {Object} userData - The user profile object returned from the API
   */
  login: (userData) => {
    sessionEpoch += 1;
    set({ user: userData, isLoadingUser: false, hasHydrated: true });
  },

  /**
   * Clears the user session, revoking backend cookie and removing profile/notifications
   */
  logout: async () => {
    sessionEpoch += 1;
    try {
      await userService.logout();
    } catch {
      // Clear local session state even if network request fails
    } finally {
      set({
        user: null,
        notifications: [],
        isLoadingUser: false,
        hasHydrated: true,
      });
    }
  },

  /**
   * Resets the user state without a full logout flow
   */
  clearUser: () => {
    sessionEpoch += 1;
    set({
      user: null,
      notifications: [],
      isLoadingUser: false,
      hasHydrated: true,
    });
  },

  /**
   * Removes a specific notification by ID
   * @param {string|number} id - The ID of the notification to dismiss
   */
  dismissNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter(
        (notification) => notification.id !== id,
      ),
    })),
}));
