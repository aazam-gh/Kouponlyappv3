import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeEvents, VendorEvents } from '../components/events/EventSections';
import { AppThemeProvider } from '../context/AppThemeContext';

const mockPush = jest.fn();
jest.mock('posthog-react-native', () => ({ usePostHog: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
const event = {
  id: 'pottery', vendor_id: 'studio', title: 'Pottery workshop', category: 'Pottery',
  location: 'Doha', description: 'Make a bowl', published: true, image_path: null,
  starts_at: new Date(Date.now() - 3600000).toISOString(),
  ends_at: new Date(Date.now() + 3600000).toISOString(), vendor: { name: 'Studio Doha' },
};
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach(client => client.clear()); });
function screen(node: React.ReactNode, populated = true) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, refetchInterval: false } } });
  clients.push(client);
  client.setQueryData(['events', 'list', 'all'], populated ? [event] : []);
  client.setQueryData(['events', 'list', 'studio'], populated ? [event] : []);
  return render(<QueryClientProvider client={client}><AppThemeProvider>{node}</AppThemeProvider></QueryClientProvider>);
}
beforeEach(() => mockPush.mockClear());
it('opens the hosting vendor with the selected event from Home', async () => {
  const view = await screen(<HomeEvents/>);
  expect(view.queryByText('Kouponly Events')).toBeNull();
  expect(view.queryByText('Discover events happening today and this week')).toBeNull();
  fireEvent.press(view.getByRole('button', { name: /Pottery workshop.*Studio Doha/ }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/kouponly/vendor/[id]', params: { id: 'studio', eventId: 'pottery' } });
});
it('opens event details from the vendor page', async () => {
  const view = await screen(<VendorEvents vendorId="studio" selectedEventId="pottery"/>);
  fireEvent.press(view.getByRole('button', { name: /Pottery workshop/ }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/kouponly/event/[id]', params: { id: 'pottery' } });
});
it('hides the section when there are no events', async () => {
  const view = await screen(<HomeEvents/>, false);
  expect(view.queryByText('Kouponly Events')).toBeNull();
});
