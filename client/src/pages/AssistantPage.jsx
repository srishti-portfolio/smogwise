import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { HazardBanner } from '../components/Air.jsx';
import { AssistantWelcome, ChatList, ChatThread } from '../components/Chat.jsx';
import { useApi } from '../context/ApiContext.jsx';
import { useAsync, useDocumentTitle } from '../lib/hooks.js';

export default function AssistantPage({ confirm = (message) => window.confirm(message) }) {
  useDocumentTitle('Assistant');
  const { chatId } = useParams();
  const navigate = useNavigate();
  const api = useApi();
  const list = useAsync([]);
  const { run: runList, setData: setChats } = list;
  const [pending, setPending] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    runList(async (signal) => (await api.listChats(signal)).chats);
  }, [api, runList]);

  async function startChat(firstMessage) {
    setCreating(true);
    setError(null);
    try {
      const { chat } = await api.createChat();
      setChats((chats) => [chat, ...chats]);
      setPending(typeof firstMessage === 'string' ? firstMessage : null);
      navigate(`/assistant/${chat.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function deleteChat(chat) {
    if (!confirm(`Delete “${chat.title}”? This cannot be undone.`)) return;
    try {
      await api.deleteChat(chat.id);
      setChats((chats) => chats.filter((c) => c.id !== chat.id));
      if (chat.id === chatId) navigate('/assistant');
    } catch (err) {
      setError(err.message);
    }
  }

  const onChatUpdated = useCallback(
    (chat) => setChats((chats) => [chat, ...chats.filter((c) => c.id !== chat.id)]),
    [setChats],
  );
  const onInitialConsumed = useCallback(() => setPending(null), []);

  return (
    <div className={`assistant ${chatId ? 'has-active' : ''}`}>
      <header className="assistant__header">
        <div>
          <p className="eyebrow">Assistant</p>
          <h1 className="page-title">Ask Smogwise</h1>
        </div>
        <HazardBanner />
      </header>

      {(error || list.status === 'error') && (
        <p className="form-alert form-alert--error" role="alert">
          {error ?? list.error.message}
        </p>
      )}

      <div className="assistant__layout">
        <ChatList
          chats={list.data}
          activeId={chatId}
          onNew={startChat}
          onDelete={deleteChat}
          creating={creating}
          loading={list.status === 'loading'}
        />
        <section className="assistant__main" aria-label="Chat">
          {chatId ? (
            <ChatThread
              key={chatId}
              chatId={chatId}
              initialMessage={pending}
              onInitialConsumed={onInitialConsumed}
              onChatUpdated={onChatUpdated}
            />
          ) : (
            <AssistantWelcome onStart={startChat} creating={creating} />
          )}
        </section>
      </div>
    </div>
  );
}
