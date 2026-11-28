import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAir } from '../context/AirContext.jsx';
import { useApi } from '../context/ApiContext.jsx';
import { formatMessage } from '../lib/format.jsx';
import { useAsync } from '../lib/hooks.js';
import { ChevronIcon, PlusIcon, SendIcon, TrashIcon } from './Icons.jsx';

export const MAX_MESSAGE = 2000;

export const STARTER_PROMPTS = [
  'Is it safe to walk my kids to school today?',
  'How do I build a DIY air filter with a box fan?',
  'What is the lowest-emission way to commute this week?',
  'Which indoor habits make smog days worse?',
];

const shortDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function ChatList({ chats, activeId, onNew, onDelete, creating, loading }) {
  return (
    <nav className="chatlist" aria-label="Saved conversations">
      <button type="button" className="btn btn--primary btn--block" onClick={() => onNew()} disabled={creating}>
        <PlusIcon /> {creating ? 'Starting…' : 'New chat'}
      </button>
      {loading && chats.length === 0 ? (
        <p className="chatlist__empty" role="status">
          Loading conversations…
        </p>
      ) : chats.length === 0 ? (
        <p className="chatlist__empty">No conversations yet. Your chats are saved here.</p>
      ) : (
        <ul className="chatlist__items">
          {chats.map((chat) => {
            const active = chat.id === activeId;
            return (
              <li key={chat.id} className={`chatlist__item ${active ? 'is-active' : ''}`}>
                <Link to={`/assistant/${chat.id}`} className="chatlist__link" aria-current={active ? 'page' : undefined}>
                  <span className="chatlist__title">{chat.title}</span>
                  <span className="chatlist__date">{shortDate(chat.updatedAt)}</span>
                </Link>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onDelete(chat)}
                  aria-label={`Delete conversation: ${chat.title}`}
                >
                  <TrashIcon />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

export function Composer({ onSend, disabled, initialValue = '' }) {
  const [value, setValue] = useState(initialValue);
  const id = useId();
  const counterId = `${id}-count`;

  useEffect(() => setValue(initialValue), [initialValue]);

  async function submit(event) {
    event?.preventDefault();
    const text = value.trim();
    if (!text || disabled) return;
    setValue('');
    const ok = await onSend(text);
    if (ok === false) setValue(text);
  }

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  }

  return (
    <form className="composer" onSubmit={submit}>
      <label htmlFor={id} className="sr-only">
        Message Smogwise
      </label>
      <textarea
        id={id}
        className="composer__input"
        rows={2}
        value={value}
        maxLength={MAX_MESSAGE}
        placeholder="Ask about masks, routes, indoor air, cleaner habits…"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={counterId}
      />
      <div className="composer__bar">
        <span id={counterId} className="composer__count">
          {value.length}/{MAX_MESSAGE} · Enter to send, Shift+Enter for a new line
        </span>
        <button type="submit" className="btn btn--primary" disabled={disabled || !value.trim()}>
          <SendIcon /> Send
        </button>
      </div>
    </form>
  );
}

function Message({ message }) {
  const mine = message.role === 'user';
  return (
    <li className={`message message--${mine ? 'user' : 'model'}`}>
      <span className="message__who">{mine ? 'You' : 'Smogwise'}</span>
      <div className="message__bubble">{mine ? <p>{message.content}</p> : formatMessage(message.content)}</div>
    </li>
  );
}

export function ChatThread({ chatId, initialMessage, onInitialConsumed, onChatUpdated }) {
  const api = useApi();
  const { coords } = useAir();
  const thread = useAsync();
  const runThread = thread.run;
  const [messages, setMessages] = useState([]);
  const [title, setTitle] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [restoredDraft, setRestoredDraft] = useState('');
  const endRef = useRef(null);
  const initialSent = useRef(false);

  useEffect(() => {
    runThread((signal) => api.getChat(chatId, signal)).then((data) => {
      if (!data) return;
      setMessages(data.messages);
      setTitle(data.chat.title);
    });
  }, [api, chatId, runThread]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, sending]);

  const send = useCallback(
    async (content) => {
      const tempId = `pending-${Date.now()}`;
      setMessages((list) => [...list, { id: tempId, role: 'user', content }]);
      setSending(true);
      setError(null);
      setRestoredDraft('');
      try {
        const result = await api.sendMessage(chatId, { content, ...(coords ?? {}) });
        setMessages((list) => [...list.filter((m) => m.id !== tempId), ...result.messages]);
        setTitle(result.chat.title);
        onChatUpdated?.(result.chat);
        return true;
      } catch (err) {
        setMessages((list) => list.filter((m) => m.id !== tempId));
        setError(err.message);
        setRestoredDraft(content);
        return false;
      } finally {
        setSending(false);
      }
    },
    [api, chatId, coords, onChatUpdated],
  );

  useEffect(() => {
    if (thread.status === 'success' && initialMessage && !initialSent.current) {
      initialSent.current = true;
      onInitialConsumed?.();
      send(initialMessage);
    }
  }, [thread.status, initialMessage, onInitialConsumed, send]);

  if (thread.status === 'error') {
    return (
      <div className="thread-state">
        <p className="form-alert form-alert--error" role="alert">
          {thread.error.status === 404 ? 'This conversation no longer exists.' : thread.error.message}
        </p>
        <Link to="/assistant">Back to all chats</Link>
      </div>
    );
  }

  return (
    <div className="thread">
      <header className="thread__header">
        <Link to="/assistant" className="back-link">
          <ChevronIcon direction="left" /> All chats
        </Link>
        <h2 className="thread__title">{title || 'Conversation'}</h2>
      </header>

      <div className="thread__scroll" role="log" aria-label="Messages" aria-busy={thread.status === 'loading'}>
        {thread.status === 'loading' && messages.length === 0 ? (
          <p className="thread-state">Loading messages…</p>
        ) : messages.length === 0 && !sending ? (
          <p className="thread-state">Ask anything about today’s air, your health, or cleaner habits.</p>
        ) : (
          <ol className="messages">
            {messages.map((message) => (
              <Message key={message.id} message={message} />
            ))}
            {sending && (
              <li className="message message--model message--typing">
                <span className="message__who">Smogwise</span>
                <div className="message__bubble">
                  <span className="typing" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="sr-only">Smogwise is writing a reply…</span>
                </div>
              </li>
            )}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p className="form-alert form-alert--error" role="alert">
          {error}
        </p>
      )}
      <Composer onSend={send} disabled={sending || thread.status === 'loading'} initialValue={restoredDraft} />
    </div>
  );
}

export function AssistantWelcome({ onStart, creating }) {
  return (
    <div className="welcome">
      <h2 className="welcome__title">What would you like to know?</h2>
      <p className="welcome__lede">
        Answers use your district’s live AQI and your household profile, and always say what difference each step makes.
      </p>
      <ul className="starters" aria-label="Suggested questions">
        {STARTER_PROMPTS.map((prompt) => (
          <li key={prompt}>
            <button type="button" className="starter" onClick={() => onStart(prompt)} disabled={creating}>
              {prompt}
            </button>
          </li>
        ))}
      </ul>
      <Composer onSend={(text) => onStart(text)} disabled={creating} />
    </div>
  );
}
