import React from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import NotificationsRoute from '../app/notifications';
import { AppThemeProvider } from '../context/AppThemeContext';
import { LocaleProvider } from '../context/LocaleContext';
import { queryClient } from '../utils/queryClient';

let mockUserId = 'alice';
const mockRead = jest.fn();
const mockDelete = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../lib/auth', () => ({ useAuth: () => ({ user: { id: mockUserId }, loading: false }) }));
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({
    from: () => ({
      select: () => ({ eq: (_field: string, owner: string) => ({ order: () => ({ limit: () => mockRead(owner) }) }) }),
      delete: () => ({ eq: (_field: string, owner: string) => ({
        eq: (_field: string, id: string) => mockDelete(owner, id),
        then: (resolve: (result: unknown) => unknown) => mockDelete(owner).then(resolve),
      }) }),
    }),
  }),
}));
jest.mock('expo-notifications', () => ({ addNotificationReceivedListener: () => ({ remove: jest.fn() }) }));

const row = (id: string, title: string) => ({
  id, title, body: '', kind: '', created_at: '2026-12-05T10:00:00Z', read_at: null, data: null,
});
const node = () => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, bottom: 34, left: 0, right: 0 } }}>
  <AppThemeProvider><LocaleProvider><QueryClientProvider client={queryClient}><NotificationsRoute /></QueryClientProvider></LocaleProvider></AppThemeProvider>
</SafeAreaProvider>;
beforeEach(() => {
  mockUserId = 'alice';
  mockRead.mockReset();
  mockDelete.mockReset();
});
afterEach(() => { cleanup(); queryClient.clear(); });

it('keeps cached notifications visible and scopes the inbox to the current account', async () => {
  let finishAlice!: (result: unknown) => void;
  mockRead.mockImplementation((owner: string) => owner === 'alice'
    ? new Promise(resolve => { finishAlice = resolve; })
    : Promise.resolve({ data: [row('2', 'Bob inbox')], error: null }));
  queryClient.setQueryData(['notifications', 'alice'], [row('1', 'Alice inbox')], { updatedAt: Date.now() - 60_000 });
  const view = await render(node());
  expect(view.getByText('Alice inbox')).toBeTruthy();
  await waitFor(() => expect(mockRead).toHaveBeenCalledTimes(1));
  mockUserId = 'bob';
  await view.rerender(node());
  expect(view.queryByText('Alice inbox')).toBeNull();
  await view.findByText('Bob inbox');
  await act(async () => finishAlice({ data: [row('3', 'Old response')], error: null }));
  expect(view.queryByText('Old response')).toBeNull();
});

it('does not restore a cleared notification from an older in-flight response', async () => {
  const oldRow = row('1', 'Clear this');
  let finish!: (result: unknown) => void;
  mockRead.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  mockDelete.mockResolvedValue({ error: null });
  queryClient.setQueryData(['notifications', 'alice'], [oldRow], { updatedAt: Date.now() - 60_000 });
  const view = await render(node());
  const clearButtons = view.getAllByLabelText(/^clear$/i);
  await fireEvent.press(clearButtons[clearButtons.length - 1]);
  expect(mockDelete).toHaveBeenCalledWith('alice', '1');
  await waitFor(() => expect(view.queryByText('Clear this')).toBeNull());
  await act(async () => finish({ data: [oldRow], error: null }));
  expect(view.queryByText('Clear this')).toBeNull();
});
