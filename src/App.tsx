import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ArrowLeft,
  Broadcast,
  ChatCircleDots,
  LockSimple,
  MagnifyingGlass,
  PaperPlaneTilt,
  X,
} from "@phosphor-icons/react";
import {
  CHANNEL_NAME,
  STORAGE_KEY,
  appendMessage,
  byMostRecent,
  dayKey,
  formatDayLabel,
  formatListTime,
  formatTime,
  hasUnread,
  loadContacts,
  markRead,
  mergeContacts,
  newMessage,
  previewOf,
  saveContacts,
  totalUnread,
  unreadCount,
  type Contact,
  type Message,
} from "./data";

type SyncState = "live" | "fallback";

type WireEvent =
  | { type: "message"; contactId: string; message: Message }
  | { type: "read"; contactId: string; at: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isWireMessage(value: unknown): value is Message {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    (value.from === "me" || value.from === "them") &&
    typeof value.text === "string" &&
    typeof value.at === "string" &&
    !Number.isNaN(Date.parse(value.at))
  );
}

function parseWireEvent(value: unknown): WireEvent | null {
  if (!isRecord(value) || typeof value.contactId !== "string") return null;

  if (value.type === "message" && isWireMessage(value.message)) {
    return {
      type: "message",
      contactId: value.contactId,
      message: value.message,
    };
  }

  if (
    value.type === "read" &&
    typeof value.at === "string" &&
    !Number.isNaN(Date.parse(value.at))
  ) {
    return { type: "read", contactId: value.contactId, at: value.at };
  }

  return null;
}

function firstName(name: string): string {
  return name.split(" ")[0] ?? name;
}

export function App() {
  const [contacts, setContacts] = useState<Contact[]>(loadContacts);
  const [activeId, setActiveId] = useState<string | null>(() => {
    const nadia = contacts.find((contact) => contact.id === "nadia");
    return nadia?.id ?? contacts[0]?.id ?? null;
  });
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>(() =>
    typeof BroadcastChannel === "undefined" ? "fallback" : "live",
  );

  const channelRef = useRef<BroadcastChannel | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const threadTitleRef = useRef<HTMLHeadingElement>(null);
  const previousThreadRef = useRef<string | null>(null);
  const wasThreadVisibleRef = useRef(mobileOpen);
  const stickToBottomRef = useRef(true);
  const forceScrollRef = useRef(false);

  const orderedContacts = useMemo(
    () => [...contacts].sort(byMostRecent),
    [contacts],
  );

  const activeContact =
    contacts.find((contact) => contact.id === activeId) ?? null;

  const normalizedQuery = query.trim().toLowerCase();
  const visibleContacts = useMemo(() => {
    if (!normalizedQuery) return orderedContacts;
    return orderedContacts.filter((contact) => {
      if (
        contact.name.toLowerCase().includes(normalizedQuery) ||
        contact.role.toLowerCase().includes(normalizedQuery)
      ) {
        return true;
      }
      return contact.messages.some((message) =>
        message.text.toLowerCase().includes(normalizedQuery),
      );
    });
  }, [normalizedQuery, orderedContacts]);

  const unreadTotal = totalUnread(contacts);
  const activeMessageCount = activeContact?.messages.length ?? 0;
  const canSend = draft.trim().length > 0 && activeContact !== null;

  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  useEffect(() => {
    let channel: BroadcastChannel | null = null;

    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent<unknown>) => {
          const wire = parseWireEvent(event.data);
          if (!wire) return;

          if (wire.type === "message") {
            setContacts((previous) =>
              appendMessage(previous, wire.contactId, wire.message),
            );
          } else {
            setContacts((previous) =>
              markRead(previous, wire.contactId, wire.at),
            );
          }
        };
        channelRef.current = channel;
        setSyncState("live");
      } catch {
        channel = null;
        setSyncState("fallback");
      }
    } else {
      setSyncState("fallback");
    }

    // Storage events are the quiet fallback: slower than BroadcastChannel,
    // but they still reconcile tabs when one is available and the other is not.
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || event.newValue === null) return;
      setContacts((previous) => mergeContacts(previous, loadContacts()));
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      if (channel) {
        channel.close();
        if (channelRef.current === channel) channelRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useLayoutEffect(() => {
    const field = composerRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 126)}px`;
  }, [draft, activeId]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const isDesktop = window.matchMedia("(min-width: 761px)").matches;
      const isVisible = isDesktop || mobileOpen;
      const justOpened = mobileOpen && !wasThreadVisibleRef.current;
      wasThreadVisibleRef.current = mobileOpen;

      if (!isVisible) {
        previousThreadRef.current = activeId;
        return;
      }

      const switched = previousThreadRef.current !== activeId;
      if (
        switched ||
        justOpened ||
        forceScrollRef.current ||
        stickToBottomRef.current
      ) {
        // A newly opened thread lands on the latest message without an
        // animated sweep from the top.
        scrollToLatest(switched || justOpened ? "auto" : "smooth");
      }
      forceScrollRef.current = false;
      previousThreadRef.current = activeId;
    });

    return () => window.cancelAnimationFrame(frame);
  }, [activeId, activeMessageCount, mobileOpen]);

  function scrollToLatest(behavior: ScrollBehavior) {
    const node = messagesRef.current;
    if (!node) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    node.scrollTo({
      top: node.scrollHeight,
      behavior: reduceMotion ? "auto" : behavior,
    });
  }

  function handleThreadScroll() {
    const node = messagesRef.current;
    if (!node) return;
    stickToBottomRef.current =
      node.scrollHeight - node.scrollTop - node.clientHeight < 120;
  }

  function broadcast(wire: WireEvent) {
    try {
      channelRef.current?.postMessage(wire);
    } catch {
      // A closed or unavailable channel should never stop local sending.
    }
  }

  function clearSearch() {
    setQuery("");
    searchRef.current?.focus();
  }

  function openContact(contact: Contact) {
    setActiveId(contact.id);
    setDraft("");
    setMobileOpen(true);
    stickToBottomRef.current = true;

    if (hasUnread(contact)) {
      const at = new Date().toISOString();
      setContacts((previous) => markRead(previous, contact.id, at));
      broadcast({ type: "read", contactId: contact.id, at });
    }

    if (window.matchMedia("(max-width: 760px)").matches) {
      window.requestAnimationFrame(() => threadTitleRef.current?.focus());
    }
  }

  function closeThread() {
    setMobileOpen(false);
    window.requestAnimationFrame(() => {
      if (activeId) {
        document.getElementById(`conversation-${activeId}`)?.focus();
      }
    });
  }

  function sendMessage() {
    if (!activeContact) return;
    const text = draft.trim();
    if (!text) return;

    const message = newMessage(text);
    setContacts((previous) =>
      appendMessage(previous, activeContact.id, message),
    );
    broadcast({
      type: "message",
      contactId: activeContact.id,
      message,
    });

    setDraft("");
    forceScrollRef.current = true;
    composerRef.current?.focus();
  }

  function handleComposerKeyDown(
    event: ReactKeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      sendMessage();
    }

    if (event.key === "Escape") {
      event.currentTarget.blur();
    }
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && query) {
      event.preventDefault();
      setQuery("");
    }
  }

  return (
    <div className="stage">
      <div className={`app${mobileOpen ? " is-thread-open" : ""}`}>
        <aside className="sidebar" aria-label="Conversations">
          <header className="brand">
            <div className="brand-lockup">
              <span className="brand-mark" aria-hidden="true">
                <ChatCircleDots size={20} weight="fill" />
              </span>
              <div className="brand-copy">
                <h1 className="brand-name">
                  Relay<span className="brand-dot">.</span>
                </h1>
                <p className="brand-tag">Local messenger</p>
              </div>
            </div>
            <span className="brand-version" aria-hidden="true">
              v1
            </span>
          </header>

          <div className="search-wrap">
            <div className="search-field">
              <MagnifyingGlass
                className="search-icon"
                size={15}
                aria-hidden="true"
              />
              <label className="sr-only" htmlFor="conversation-search">
                Search conversations
              </label>
              <input
                ref={searchRef}
                id="conversation-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search people or messages"
                autoComplete="off"
                spellCheck={false}
              />
              {query ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={clearSearch}
                >
                  <X size={12} weight="bold" aria-hidden="true" />
                  <span className="sr-only">Clear search</span>
                </button>
              ) : (
                <kbd aria-hidden="true">/</kbd>
              )}
            </div>
          </div>

          <div className="list-head">
            <p className="eyebrow">Conversations</p>
            <p className={`list-count${unreadTotal > 0 ? " has-unread" : ""}`}>
              {unreadTotal > 0 ? `${unreadTotal} unread` : "All read"}
            </p>
          </div>

          <p className="sr-only" role="status">
            {normalizedQuery
              ? `${visibleContacts.length} ${
                  visibleContacts.length === 1 ? "conversation" : "conversations"
                } found`
              : ""}
          </p>

          {visibleContacts.length > 0 ? (
            <ul className="conversation-list" id="conversation-list">
              {visibleContacts.map((contact) => {
                const unread = unreadCount(contact);
                const last = contact.messages[contact.messages.length - 1];
                const isActive = contact.id === activeContact?.id;

                return (
                  <li key={contact.id}>
                    <button
                      id={`conversation-${contact.id}`}
                      type="button"
                      className={`conversation${
                        isActive ? " is-active" : ""
                      }${unread > 0 ? " has-new" : ""}`}
                      onClick={() => openContact(contact)}
                      aria-current={isActive ? "true" : undefined}
                    >
                      <span
                        className="avatar"
                        style={{ background: contact.color }}
                        aria-hidden="true"
                      >
                        {contact.initials}
                      </span>
                      <span className="conversation-body">
                        <span className="conversation-name">{contact.name}</span>
                        <span className="conversation-preview">
                          {previewOf(contact)}
                        </span>
                      </span>
                      <span className="conversation-meta">
                        {last ? (
                          <time dateTime={last.at}>
                            {formatListTime(last.at)}
                          </time>
                        ) : (
                          <span aria-hidden="true">—</span>
                        )}
                        {unread > 0 ? (
                          <span className="unread-badge" aria-hidden="true">
                            {unread > 9 ? "9+" : unread}
                          </span>
                        ) : (
                          <span className="unread-space" aria-hidden="true" />
                        )}
                      </span>
                      {unread > 0 && (
                        <span className="sr-only">
                          {unread} unread {unread === 1 ? "message" : "messages"}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="no-results">
              <p className="no-results-title">No matches</p>
              <p className="no-results-copy">
                Try a name, a role, or a word from a message.
              </p>
              <button type="button" className="quiet-button" onClick={clearSearch}>
                Clear search
              </button>
            </div>
          )}

          <footer className="sidebar-foot">
            <span className="sync-icon" aria-hidden="true">
              <Broadcast size={15} />
            </span>
            <div className="sync-copy">
              <p className="sync-title">Local-first</p>
              <p className="sync-detail">
                {syncState === "live"
                  ? "Live across open tabs"
                  : "Saved in this browser"}
              </p>
            </div>
            <span
              className={`sync-light${syncState === "live" ? " is-live" : ""}`}
              aria-hidden="true"
            />
          </footer>
        </aside>

        <section
          className="thread"
          aria-label={
            activeContact
              ? `Conversation with ${activeContact.name}`
              : "Conversation"
          }
        >
          {activeContact ? (
            <>
              <header className="thread-head">
                <button
                  type="button"
                  className="back-button"
                  onClick={closeThread}
                  aria-label="Back to all conversations"
                >
                  <ArrowLeft size={16} weight="bold" aria-hidden="true" />
                  <span>Chats</span>
                </button>
                <span
                  className="avatar avatar-thread"
                  style={{ background: activeContact.color }}
                  aria-hidden="true"
                >
                  {activeContact.initials}
                </span>
                <div className="thread-copy">
                  <h2 ref={threadTitleRef} tabIndex={-1}>
                    {activeContact.name}
                  </h2>
                  <p>{activeContact.role}</p>
                </div>
                <span className="local-pill">
                  <LockSimple size={11} weight="bold" aria-hidden="true" />
                  <span aria-hidden="true">Local</span>
                  <span className="sr-only">
                    Messages are stored in this browser
                  </span>
                </span>
              </header>

              <div
                className="messages"
                ref={messagesRef}
                onScroll={handleThreadScroll}
              >
                {activeContact.messages.length > 0 ? (
                  <ol
                    className="message-list"
                    aria-label={`Messages with ${activeContact.name}`}
                  >
                    {activeContact.messages.map((message, index) => {
                      const previous =
                        index > 0
                          ? activeContact.messages[index - 1]
                          : undefined;
                      const newDay =
                        !previous ||
                        dayKey(previous.at) !== dayKey(message.at);
                      const grouped =
                        previous !== undefined &&
                        !newDay &&
                        previous.from === message.from;
                      const mine = message.from === "me";

                      return (
                        <Fragment key={message.id}>
                          {newDay && (
                            <li className="date-row">
                              <span>{formatDayLabel(message.at)}</span>
                            </li>
                          )}
                          <li
                            className={`message-row ${message.from} ${
                              grouped ? "is-grouped" : "starts-group"
                            }`}
                          >
                            <div className="message-stack">
                              <div className="bubble">
                                <span className="sr-only">
                                  {mine
                                    ? "You said: "
                                    : `${activeContact.name} said: `}
                                </span>
                                <p>{message.text}</p>
                              </div>
                              <time
                                className="bubble-time"
                                dateTime={message.at}
                              >
                                {formatTime(message.at)}
                              </time>
                            </div>
                          </li>
                        </Fragment>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="thread-empty">
                    <span className="empty-mark" aria-hidden="true">
                      <ChatCircleDots size={27} />
                    </span>
                    <h3>No messages yet</h3>
                    <p>
                      Send the first note to {firstName(activeContact.name)}. It
                      stays on this device.
                    </p>
                  </div>
                )}
              </div>

              <form
                className="composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  sendMessage();
                }}
              >
                <div className="composer-inner">
                  <label className="sr-only" htmlFor="composer-input">
                    Message {activeContact.name}
                  </label>
                  <div className="composer-box">
                    <textarea
                      id="composer-input"
                      ref={composerRef}
                      rows={1}
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      placeholder={`Message ${firstName(activeContact.name)}…`}
                      aria-describedby="composer-hint"
                    />
                    <button
                      type="submit"
                      className="send-button"
                      disabled={!canSend}
                      aria-label={`Send message to ${activeContact.name}`}
                    >
                      <PaperPlaneTilt
                        size={17}
                        weight="fill"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <p className="composer-hint" id="composer-hint">
                    <span>
                      Enter to send <span aria-hidden="true">·</span> Shift +
                      Enter for a new line
                    </span>
                    <span className="composer-local">Stored locally</span>
                  </p>
                </div>
              </form>
            </>
          ) : (
            <div className="thread-empty thread-void">
              <span className="empty-mark" aria-hidden="true">
                <ChatCircleDots size={27} />
              </span>
              <h2>Pick a conversation</h2>
              <p>Choose someone from the list to start reading.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
