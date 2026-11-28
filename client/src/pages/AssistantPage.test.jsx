import { screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { useAir } from '../context/AirContext.jsx';
import { axe } from '../setupTests.js';
import { createFakeApi, renderWithApp } from '../testUtils.jsx';
import AssistantPage from './AssistantPage.jsx';

const CHATS = [
  { id: 'c1', title: 'School run advice', createdAt: '2026-11-20T08:00:00Z', updatedAt: '2026-11-21T08:00:00Z' },
  { id: 'c2', title: 'Purifier sizing', createdAt: '2026-11-19T08:00:00Z', updatedAt: '2026-11-19T08:00:00Z' },
];

function AutoLocate() {
  const { locate, status } = useAir();
  useEffect(() => {
    if (status === 'idle') locate();
  }, [status, locate]);
  return null;
}

function renderAssistant({ api = createFakeApi(), route = '/assistant', confirm = () => true, withAir = false } = {}) {
  return {
    user: userEvent.setup(),
    ...renderWithApp(
      <>
        {withAir && <AutoLocate />}
        <AssistantPage confirm={confirm} />
      </>,
      { api, route, path: '/assistant/:chatId?' },
    ),
  };
}

describe('AssistantPage', () => {
  it('lists saved conversations and welcomes the user', async () => {
    renderAssistant({ api: createFakeApi({ listChats: vi.fn(async () => ({ chats: CHATS })) }) });
    const nav = await screen.findByRole('navigation', { name: 'Saved conversations' });
    expect(await within(nav).findByRole('link', { name: /School run advice/ })).toHaveAttribute('href', '/assistant/c1');
    expect(screen.getByRole('heading', { name: 'What would you like to know?' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Suggested questions' })).toBeInTheDocument();
  });

  it('starts a new chat from a suggested question and shows the AI reply', async () => {
    const api = createFakeApi();
    const { user } = renderAssistant({ api, withAir: true });
    await screen.findByText('AQI 245'); // live air context is ready
    await user.click(screen.getByRole('button', { name: 'Is it safe to walk my kids to school today?' }));

    expect(api.createChat).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/assistant/c-new'));
    await waitFor(() =>
      expect(api.sendMessage).toHaveBeenCalledWith('c-new', { content: 'Is it safe to walk my kids to school today?', lat: 28.61, lon: 77.21 }),
    );
    expect(api.sendMessage).toHaveBeenCalledTimes(1);

    const log = screen.getByRole('log', { name: 'Messages' });
    expect(await within(log).findByText('Seal windows')).toHaveProperty('tagName', 'STRONG');
    expect(within(log).getByText('Is it safe to walk my kids to school today?')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Is it safe to walk my kids/ })).toBeInTheDocument();
  });

  it('opens an existing chat with its history and sends with Enter', async () => {
    const api = createFakeApi({
      listChats: vi.fn(async () => ({ chats: CHATS })),
      getChat: vi.fn(async () => ({
        chat: CHATS[0],
        messages: [
          { id: '1', role: 'user', content: 'Can we walk?', createdAt: 't' },
          { id: '2', role: 'model', content: 'Not today.', createdAt: 't' },
        ],
      })),
    });
    const { user } = renderAssistant({ api, route: '/assistant/c1' });
    expect(await screen.findByText('Not today.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /School run advice/ })).toHaveAttribute('aria-current', 'page');

    const box = screen.getByLabelText('Message Smogwise');
    await user.type(box, 'What about masks?{Enter}');
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith('c1', expect.objectContaining({ content: 'What about masks?' })));
    expect(box).toHaveValue('');
  });

  it('keeps Shift+Enter as a new line and enforces the length counter', async () => {
    const api = createFakeApi({ getChat: vi.fn(async () => ({ chat: CHATS[0], messages: [] })) });
    const { user } = renderAssistant({ api, route: '/assistant/c1' });
    const box = await screen.findByLabelText('Message Smogwise');
    await user.type(box, 'line one{Shift>}{Enter}{/Shift}line two');
    expect(box).toHaveValue('line one\nline two');
    expect(screen.getByText(/17\/2000/)).toBeInTheDocument();
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('restores the draft and shows an error when sending fails', async () => {
    const api = createFakeApi({
      getChat: vi.fn(async () => ({ chat: CHATS[0], messages: [] })),
      sendMessage: vi.fn(async () => Promise.reject(new ApiError(429, 'You are sending requests very quickly.'))),
    });
    const { user } = renderAssistant({ api, route: '/assistant/c1' });
    const box = await screen.findByLabelText('Message Smogwise');
    await user.type(box, 'Hello?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You are sending requests very quickly.');
    expect(box).toHaveValue('Hello?');
    expect(screen.queryByText('Hello?', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('explains when a conversation does not exist (or belongs to someone else)', async () => {
    const api = createFakeApi({ getChat: vi.fn(async () => Promise.reject(new ApiError(404, 'Conversation not found.'))) });
    renderAssistant({ api, route: '/assistant/c9' });
    expect(await screen.findByText('This conversation no longer exists.')).toBeInTheDocument();
  });

  it('shows other thread errors verbatim', async () => {
    const api = createFakeApi({ getChat: vi.fn(async () => Promise.reject(new ApiError(500, 'Server error.'))) });
    renderAssistant({ api, route: '/assistant/c9' });
    expect(await screen.findByText('Server error.')).toBeInTheDocument();
  });

  it('deletes a conversation after confirmation', async () => {
    const api = createFakeApi({ listChats: vi.fn(async () => ({ chats: CHATS })) });
    const confirm = vi.fn(() => true);
    const { user } = renderAssistant({ api, route: '/assistant/c1', confirm });
    await user.click(await screen.findByRole('button', { name: 'Delete conversation: School run advice' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/cannot be undone/));
    expect(api.deleteChat).toHaveBeenCalledWith('c1');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/assistant$/));
    expect(screen.queryByRole('link', { name: /School run advice/ })).not.toBeInTheDocument();
  });

  it('does nothing when deletion is cancelled, and reports failures', async () => {
    const api = createFakeApi({
      listChats: vi.fn(async () => ({ chats: CHATS })),
      deleteChat: vi.fn(async () => Promise.reject(new ApiError(500, 'Could not delete.'))),
    });
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { user } = renderAssistant({ api, confirm });
    const button = await screen.findByRole('button', { name: 'Delete conversation: Purifier sizing' });
    await user.click(button);
    expect(api.deleteChat).not.toHaveBeenCalled();
    await user.click(button);
    expect(await screen.findByText('Could not delete.')).toBeInTheDocument();
  });

  it('reports a failure to create a chat and to load the list', async () => {
    const api = createFakeApi({
      listChats: vi.fn(async () => Promise.reject(new ApiError(500, 'List failed.'))),
      createChat: vi.fn(async () => Promise.reject(new ApiError(500, 'Create failed.'))),
    });
    const { user } = renderAssistant({ api });
    expect(await screen.findByText('List failed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /New chat/ }));
    expect(await screen.findByText('Create failed.')).toBeInTheDocument();
  });

  it('starts a blank chat from the New chat button', async () => {
    const api = createFakeApi();
    const { user } = renderAssistant({ api });
    await user.click(await screen.findByRole('button', { name: /New chat/ }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/assistant/c-new'));
    expect(await screen.findByText(/Ask anything about today/)).toBeInTheDocument();
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('shows the AQI and its hazards at the top when air is bad', async () => {
    renderAssistant({ withAir: true });
    const banner = await screen.findByRole('region', { name: 'Air quality' });
    expect(await within(banner).findByText('AQI 245')).toBeInTheDocument();
    expect(within(banner).getByText('People with heart disease are at greater risk.')).toBeInTheDocument();
    expect(within(banner).getByText('India AQI · CPCB')).toBeInTheDocument();
  });

  it('has no detectable accessibility violations', async () => {
    renderAssistant({ api: createFakeApi({ listChats: vi.fn(async () => ({ chats: CHATS })) }) });
    await screen.findByRole('link', { name: /School run advice/ });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe('AssistantPage without a confirm prop', () => {
  it('asks with the browser confirm dialog before deleting', async () => {
    const browserConfirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const api = createFakeApi({ listChats: vi.fn(async () => ({ chats: CHATS })) });
    const user = userEvent.setup();
    renderWithApp(<AssistantPage />, { api, route: '/assistant', path: '/assistant/:chatId?' });
    await user.click(await screen.findByRole('button', { name: 'Delete conversation: Purifier sizing' }));
    expect(browserConfirm).toHaveBeenCalledWith(expect.stringMatching(/cannot be undone/));
    expect(api.deleteChat).not.toHaveBeenCalled();
    browserConfirm.mockRestore();
  });
});
