import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useUserStore } from '@/stores/userStore.js';
import { userService } from '@/services/userService.js';

describe('useUserStore', () => {
  beforeEach(() => {
    useUserStore.setState({
      user: null,
      isLoadingUser: false,
      hasHydrated: false,
      notifications: [],
    });
  });

  it('starts with default initial state', () => {
    const state = useUserStore.getState();
    expect(state.user).toBeNull();
    expect(state.isLoadingUser).toBe(false);
    expect(state.hasHydrated).toBe(false);
    expect(state.notifications).toEqual([]);
  });

  it('updates user profile upon login', () => {
    const userData = {
      id: 42,
      name: 'Maria Souza',
      email: 'maria@example.com',
    };
    useUserStore.getState().login(userData);
    expect(useUserStore.getState().user).toEqual(userData);
  });

  it('clears user and notifications upon logout and calls userService.logout', async () => {
    const logoutSpy = vi
      .spyOn(userService, 'logout')
      .mockResolvedValue({ success: true });
    useUserStore.setState({
      user: { id: 1, name: 'Lucas' },
      notifications: [{ id: 'n1', text: 'Novo artigo disponível' }],
    });

    await useUserStore.getState().logout();

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    const state = useUserStore.getState();
    expect(state.user).toBeNull();
    expect(state.notifications).toEqual([]);
    logoutSpy.mockRestore();
  });

  it('hydrates user via getMe and toggles isLoadingUser', async () => {
    const getMeSpy = vi.spyOn(userService, 'getMe').mockResolvedValue({
      success: true,
      data: {
        user: {
          id: 'u1',
          name: 'Vinicius',
          email: 'vini@example.com',
          avatar: null,
        },
      },
    });

    await useUserStore.getState().hydrateUser();

    expect(getMeSpy).toHaveBeenCalledTimes(1);
    expect(useUserStore.getState().isLoadingUser).toBe(false);
    expect(useUserStore.getState().user).toEqual({
      id: 'u1',
      name: 'Vinicius',
      email: 'vini@example.com',
      avatar: null,
    });
    expect(useUserStore.getState().hasHydrated).toBe(true);
    getMeSpy.mockRestore();
  });

  it('finishes session hydration when the session check fails', async () => {
    const getMeSpy = vi
      .spyOn(userService, 'getMe')
      .mockRejectedValue(new Error('Unavailable'));

    await useUserStore.getState().hydrateUser();

    expect(useUserStore.getState().user).toBeNull();
    expect(useUserStore.getState().hasHydrated).toBe(true);
    expect(useUserStore.getState().isLoadingUser).toBe(false);
    getMeSpy.mockRestore();
  });

  it('clears user state and notifications when clearUser is called', () => {
    useUserStore.setState({
      user: { id: 1, name: 'Lucas' },
      notifications: [{ id: 'n1', text: 'Alerta' }],
    });

    useUserStore.getState().clearUser();

    const state = useUserStore.getState();
    expect(state.user).toBeNull();
    expect(state.notifications).toEqual([]);
  });

  it('does not let slow hydrateUser overwrite a subsequent login', async () => {
    let resolveGetMe;
    const getMeSpy = vi.spyOn(userService, 'getMe').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGetMe = resolve;
        }),
    );

    const hydratePromise = useUserStore.getState().hydrateUser();
    const loggedInUser = { id: 'u2', name: 'Maria' };
    useUserStore.getState().login(loggedInUser);

    resolveGetMe({ success: true, data: { user: null } });
    await hydratePromise;

    expect(useUserStore.getState().user).toEqual(loggedInUser);
    expect(useUserStore.getState().isLoadingUser).toBe(false);
    getMeSpy.mockRestore();
  });

  it('dismisses a notification by ID', () => {
    useUserStore.setState({
      notifications: [
        { id: 1, message: 'Notificação 1' },
        { id: 2, message: 'Notificação 2' },
      ],
    });

    useUserStore.getState().dismissNotification(1);

    const remaining = useUserStore.getState().notifications;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(2);
  });
});
