import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { axe } from '../setupTests.js';
import { createFakeApi, renderWithApp } from '../testUtils.jsx';
import { AssistantWelcome, ChatList, ChatThread, Composer, MAX_MESSAGE, STARTER_PROMPTS } from './Chat.jsx';

const CHATS = [
  { id: 'c1', title: 'School run advice', createdAt: '2026-11-20T08:00:00Z', updatedAt: '2026-11-21T08:00:00Z' },
  { id: 'c2', title: 'Purifier sizing', createdAt: '2026-11-19T08:00:00Z', updatedAt: '2026-11-19T08:00:00Z' },
];

function renderList(props = {}) {
  const handlers = { onNew: vi.fn(), onDelete: vi.fn() };
  render(
    <MemoryRouter>
      <ChatList chats={CHATS} activeId="c1" {...handlers} {...props} />
    </MemoryRouter>,
  );
  return { ...handlers, user: userEvent.setup() };
}

describe('ChatList', () => {
  it('lists saved conversations with links, dates and the active one marked', () => {
    renderList();
    const nav = screen.getByRole('navigation', { name: 'Saved conversations' });
    const active = within(nav).getByRole('link', { name: /School run advice/ });
    expect(active).toHaveAttribute('href', '/assistant/c1');
    expect(active).toHaveAttribute('aria-current', 'page');
    expect(active).toHaveTextContent('21 Nov');
    expect(within(nav).getByRole('link', { name: /Purifier sizing/ })).not.toHaveAttribute('aria-current');
  });

  it('starts and deletes conversations', async () => {
    const { user, onNew, onDelete } = renderList();
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(onNew).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Delete conversation: Purifier sizing' }));
    expect(onDelete).toHaveBeenCalledWith(CHATS[1]);
  });

  it('shows progress while a chat is being created', () => {
    renderList({ creating: true });
    expect(screen.getByRole('button', { name: 'Starting…' })).toBeDisabled();
  });

  it('shows loading and empty states', () => {
    const { unmount } = render(
      <MemoryRouter>
        <ChatList chats={[]} loading onNew={vi.fn()} onDelete={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading conversations…');
    unmount();
    renderList({ chats: [] });
    expect(screen.getByText(/No conversations yet/)).toBeInTheDocument();
  });
});

describe('Composer', () => {
  function renderComposer(props = {}) {
    const onSend = props.onSend ?? vi.fn(async () => true);
    render(<Composer onSend={onSend} {...props} />);
    return { onSend, user: userEvent.setup(), box: screen.getByLabelText('Message Smogwise') };
  }

  it('sends the trimmed message on Enter and clears the box', async () => {
    const { user, onSend, box } = renderComposer();
    await user.type(box, '  Is it safe to jog?  {Enter}');
    expect(onSend).toHaveBeenCalledWith('Is it safe to jog?');
    expect(box).toHaveValue('');
  });

  it('adds a new line with Shift+Enter instead of sending', async () => {
    const { user, onSend, box } = renderComposer();
    await user.type(box, 'Line one{Shift>}{Enter}{/Shift}Line two');
    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue('Line one\nLine two');
  });

  it('keeps Send disabled until there is text and shows a character count', async () => {
    const { user, box } = renderComposer();
    const send = screen.getByRole('button', { name: 'Send' });
    expect(send).toBeDisabled();
    await user.type(box, '   ');
    expect(send).toBeDisabled();
    await user.type(box, 'Hi');
    expect(send).toBeEnabled();
    expect(box).toHaveAccessibleDescription(new RegExp(`5/${MAX_MESSAGE}`));
    expect(box).toHaveAttribute('maxlength', String(MAX_MESSAGE));
  });

  it('puts the text back if sending fails', async () => {
    const { user, box } = renderComposer({ onSend: vi.fn(async () => false) });
    await user.type(box, 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(box).toHaveValue('Hello');
  });

  it('does not send while disabled, and starts from an initial value', async () => {
    const { user, onSend, box } = renderComposer({ disabled: true, initialValue: 'Restored draft' });
    expect(box).toHaveValue('Restored draft');
    await user.type(box, '{Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('AssistantWelcome', () => {
  it('offers starter questions and a free-text box', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(<AssistantWelcome onStart={onStart} />);
    const starters = within(screen.getByRole('list', { name: 'Suggested questions' })).getAllByRole('button');
    expect(starters.map((b) => b.textContent)).toEqual(STARTER_PROMPTS);

    await user.click(starters[1]);
    expect(onStart).toHaveBeenCalledWith(STARTER_PROMPTS[1]);
    await user.type(screen.getByLabelText('Message Smogwise'), 'Best mask for kids?{Enter}');
    expect(onStart).toHaveBeenLastCalledWith('Best mask for kids?');
  });

  it('disables the starters while a chat is being created', () => {
    render(<AssistantWelcome onStart={vi.fn()} creating />);
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
  });
});

describe('ChatThread', () => {
  const chat = { id: 'c1', title: 'School run advice', createdAt: '2026-11-20T08:00:00Z', updatedAt: '2026-11-21T08:00:00Z' };

  function renderThread(api, props = {}) {
    renderWithApp(<ChatThread chatId="c1" {...props} />, { api });
    return userEvent.setup();
  }

  it('loads the saved messages and title, formatting the assistant reply', async () => {
    const api = createFakeApi({
      getChat: vi.fn(async () => ({
        chat,
        messages: [
          { id: 'm1', role: 'user', content: 'Can we walk to school?', createdAt: chat.createdAt },
          { id: 'm2', role: 'model', content: 'Take the **back lane** today.', createdAt: chat.createdAt },
        ],
      })),
    });
    renderThread(api);
    expect(await screen.findByRole('heading', { name: 'School run advice' })).toBeInTheDocument();
    expect(api.getChat).toHaveBeenCalledWith('c1', expect.any(AbortSignal));
    const log = screen.getByRole('log', { name: 'Messages' });
    expect(within(log).getByText('Can we walk to school?')).toBeInTheDocument();
    expect(within(log).getByText('back lane').tagName).toBe('STRONG');
  });

  it('sends a message, shows the reply and reports the updated chat', async () => {
    const api = createFakeApi();
    const onChatUpdated = vi.fn();
    const user = renderThread(api, { onChatUpdated });
    expect(await screen.findByText(/Ask anything about today/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Message Smogwise'), 'Should I run the purifier?{Enter}');
    expect(api.sendMessage).toHaveBeenCalledWith('c1', { content: 'Should I run the purifier?' });
    expect(await screen.findByText('Stay in today.')).toBeInTheDocument();
    expect(onChatUpdated).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', title: 'Should I run the purifier?' }));
  });

  it('restores the draft and explains the problem when sending fails', async () => {
    const api = createFakeApi({ sendMessage: vi.fn(async () => Promise.reject(new ApiError(503, 'The assistant is busy.'))) });
    const user = renderThread(api);
    const box = await screen.findByLabelText('Message Smogwise');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled());
    await user.type(box, 'Hello?{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('The assistant is busy.');
    expect(box).toHaveValue('Hello?');
    expect(screen.queryByText('Hello?', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('sends a starter question automatically, exactly once', async () => {
    const api = createFakeApi();
    const onInitialConsumed = vi.fn();
    renderThread(api, { initialMessage: 'Is it safe to jog?', onInitialConsumed });
    expect(await screen.findByText('Stay in today.')).toBeInTheDocument();
    expect(onInitialConsumed).toHaveBeenCalledOnce();
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('explains when a conversation no longer exists', async () => {
    renderThread(createFakeApi({ getChat: vi.fn(async () => Promise.reject(new ApiError(404, 'Not found.'))) }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This conversation no longer exists.');
    expect(screen.getByRole('link', { name: 'Back to all chats' })).toHaveAttribute('href', '/assistant');
  });

  it('shows other loading errors as they are', async () => {
    renderThread(createFakeApi({ getChat: vi.fn(async () => Promise.reject(new ApiError(500, 'Server error.'))) }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error.');
  });

  it('has no detectable accessibility violations', async () => {
    const { container } = renderWithApp(<ChatThread chatId="c1" />, { api: createFakeApi() });
    await screen.findByText(/Ask anything about today/);
    expect(await axe(container)).toHaveNoViolations();
  });
});
