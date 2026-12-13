export type MessageSender = "me" | "them";

export interface Message {
  id: string;
  from: MessageSender;
  text: string;
  at: string;
}

export interface Contact {
  id: string;
  name: string;
  role: string;
  initials: string;
  color: string;
  lastReadAt: string;
  messages: Message[];
}

export const STORAGE_KEY = "relay-v1";
export const CHANNEL_NAME = "relay-v1";
export const STORE_VERSION = 1;

const BLUE = "#2F6FED";

const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

const weekdayShortFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
});

const weekdayLongFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
});

const monthDayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const monthDayYearFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function isoMinutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function seedMessage(
  id: string,
  from: MessageSender,
  text: string,
  minutesAgo: number,
): Message {
  return { id, from, text, at: isoMinutesAgo(minutesAgo) };
}

/** Four people with just enough history for the conversation list to feel lived in. */
export function seedContacts(): Contact[] {
  return [
    {
      id: "nadia",
      name: "Nadia Rahman",
      role: "Product lead",
      initials: "NR",
      color: BLUE,
      lastReadAt: isoMinutesAgo(6),
      messages: [
        seedMessage(
          "nadia-1",
          "them",
          "Morning. I left the handoff doc in the shared folder and cleaned up the offline notes.",
          190,
        ),
        seedMessage(
          "nadia-2",
          "me",
          "Read it. The tab-sync section is clear. I'll wire the BroadcastChannel part first.",
          176,
        ),
        seedMessage(
          "nadia-3",
          "them",
          "Good. Keep the fallback quiet if it isn't available. A small status line is enough.",
          162,
        ),
        seedMessage(
          "nadia-4",
          "me",
          "Agreed. No banners. The list just stays honest about what is local.",
          150,
        ),
        seedMessage(
          "nadia-5",
          "them",
          "That is the whole product, really. Calm software.",
          95,
        ),
        seedMessage(
          "nadia-6",
          "me",
          "I'm on the composer now. Enter sends, Shift + Enter breaks the line.",
          60,
        ),
        seedMessage(
          "nadia-7",
          "them",
          "Perfect. Ping me when the build is green.",
          12,
        ),
      ],
    },
    {
      id: "theo",
      name: "Theo Almeida",
      role: "Design engineer",
      initials: "TA",
      color: "#356C8E",
      lastReadAt: isoMinutesAgo(60),
      messages: [
        seedMessage(
          "theo-1",
          "me",
          "Do you have ten minutes to look at the composer spacing?",
          1560,
        ),
        seedMessage(
          "theo-2",
          "them",
          "After standup. I only have one note about the send button.",
          1545,
        ),
        seedMessage(
          "theo-3",
          "them",
          "It should feel steady, not loud. Calm is a feature here.",
          9,
        ),
        seedMessage(
          "theo-4",
          "them",
          "Also, the empty-thread copy is in the design doc. Short and plain.",
          8,
        ),
      ],
    },
    {
      id: "mira",
      name: "Mira Chen",
      role: "Operations",
      initials: "MC",
      color: "#5A5FA8",
      lastReadAt: isoMinutesAgo(120),
      messages: [
        seedMessage(
          "mira-1",
          "them",
          "Demo laptop is charged and waiting in the studio.",
          1800,
        ),
        seedMessage(
          "mira-2",
          "me",
          "Thank you. I'll bring the USB-C dongle just in case.",
          1770,
        ),
        seedMessage(
          "mira-3",
          "them",
          "There is no signal in that room, by the way.",
          1700,
        ),
        seedMessage(
          "mira-4",
          "me",
          "Good thing Relay doesn't need any.",
          1660,
        ),
        seedMessage(
          "mira-5",
          "them",
          "Exactly. Local by design, not by accident.",
          41,
        ),
      ],
    },
    {
      id: "jonas",
      name: "Jonas Weber",
      role: "Platform engineer",
      initials: "JW",
      color: "#2F6B72",
      lastReadAt: isoMinutesAgo(60),
      messages: [
        seedMessage(
          "jonas-1",
          "them",
          "Storage schema is on the branch. It is one key, as promised.",
          1620,
        ),
        seedMessage(
          "jonas-2",
          "me",
          "One key, four conversations. I like it.",
          1590,
        ),
        seedMessage(
          "jonas-3",
          "them",
          "If you version it later, keep the migration boring.",
          1500,
        ),
        seedMessage(
          "jonas-4",
          "me",
          "Boring is the plan. No network, no surprises.",
          1470,
        ),
      ],
    },
  ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseIso(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return Number.isNaN(Date.parse(value)) ? null : value;
}

function isMessage(value: unknown): value is Message {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    (value.from === "me" || value.from === "them") &&
    typeof value.text === "string" &&
    parseIso(value.at) !== null
  );
}

function parseContacts(value: unknown): Contact[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;

  const contacts: Contact[] = [];
  const ids = new Set<string>();

  for (const item of value) {
    if (!isRecord(item) || !Array.isArray(item.messages)) return null;
    if (!item.messages.every(isMessage)) return null;

    const lastReadAt = parseIso(item.lastReadAt);
    if (
      typeof item.id !== "string" ||
      typeof item.name !== "string" ||
      typeof item.role !== "string" ||
      typeof item.initials !== "string" ||
      item.id.length === 0 ||
      item.name.length === 0 ||
      ids.has(item.id)
    ) {
      return null;
    }

    const color =
      typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color)
        ? item.color
        : BLUE;

    ids.add(item.id);
    contacts.push({
      id: item.id,
      name: item.name,
      role: item.role,
      initials: item.initials,
      color,
      lastReadAt: lastReadAt ?? new Date(0).toISOString(),
      messages: [...item.messages].sort(byTimestamp),
    });
  }

  return contacts;
}

export function loadContacts(): Contact[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (
        isRecord(parsed) &&
        parsed.version === STORE_VERSION &&
        Array.isArray(parsed.contacts)
      ) {
        const contacts = parseContacts(parsed.contacts);
        if (contacts) return contacts;
      }
    }
  } catch {
    // Private mode, a full quota, or damaged JSON. Seeded data still works.
  }
  return seedContacts();
}

export function saveContacts(contacts: Contact[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORE_VERSION, contacts }),
    );
  } catch {
    // Persistence is best-effort; the in-memory session stays usable.
  }
}

function byTimestamp(a: Message, b: Message): number {
  return Date.parse(a.at) - Date.parse(b.at);
}

export function lastMessage(contact: Contact): Message | undefined {
  return contact.messages[contact.messages.length - 1];
}

export function hasUnread(contact: Contact): boolean {
  const readAt = Date.parse(contact.lastReadAt);
  return contact.messages.some(
    (message) => message.from === "them" && Date.parse(message.at) > readAt,
  );
}

export function unreadCount(contact: Contact): number {
  const readAt = Date.parse(contact.lastReadAt);
  return contact.messages.filter(
    (message) => message.from === "them" && Date.parse(message.at) > readAt,
  ).length;
}

export function totalUnread(contacts: Contact[]): number {
  return contacts.reduce((sum, contact) => sum + unreadCount(contact), 0);
}

export function latestAt(contact: Contact): number {
  const latest = lastMessage(contact);
  return latest ? Date.parse(latest.at) : 0;
}

export function byMostRecent(a: Contact, b: Contact): number {
  return latestAt(b) - latestAt(a);
}

export function newMessage(text: string): Message {
  let id: string;
  try {
    id = crypto.randomUUID();
  } catch {
    id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
  return { id, from: "me", text, at: new Date().toISOString() };
}

/** Adds a message unless its id already exists. Returns the same array when nothing changed. */
export function appendMessage(
  contacts: Contact[],
  contactId: string,
  message: Message,
): Contact[] {
  const contact = contacts.find((entry) => entry.id === contactId);
  if (!contact || contact.messages.some((entry) => entry.id === message.id)) {
    return contacts;
  }
  return contacts.map((entry) =>
    entry.id === contactId
      ? {
          ...entry,
          messages: [...entry.messages, message].sort(byTimestamp),
        }
      : entry,
  );
}

/** Moves the read marker forward, never backwards. */
export function markRead(
  contacts: Contact[],
  contactId: string,
  at: string,
): Contact[] {
  const nextAt = Date.parse(at);
  if (Number.isNaN(nextAt)) return contacts;

  let changed = false;
  const next = contacts.map((contact) => {
    if (
      contact.id !== contactId ||
      nextAt <= Date.parse(contact.lastReadAt)
    ) {
      return contact;
    }
    changed = true;
    return { ...contact, lastReadAt: at };
  });
  return changed ? next : contacts;
}

/**
 * Unions messages and read markers from another tab. Returns the same array
 * when there is nothing new, which keeps storage event echoes from looping.
 */
export function mergeContacts(current: Contact[], incoming: Contact[]): Contact[] {
  let changed = false;

  const next = current.map((contact) => {
    const other = incoming.find((entry) => entry.id === contact.id);
    if (!other) return contact;

    const known = new Set(contact.messages.map((message) => message.id));
    const additions = other.messages.filter((message) => !known.has(message.id));
    const readAt = Math.max(
      Date.parse(contact.lastReadAt),
      Date.parse(other.lastReadAt),
    );

    if (additions.length === 0 && readAt === Date.parse(contact.lastReadAt)) {
      return contact;
    }

    changed = true;
    return {
      ...contact,
      lastReadAt:
        readAt > Date.parse(contact.lastReadAt)
          ? new Date(readAt).toISOString()
          : contact.lastReadAt,
      messages:
        additions.length > 0
          ? [...contact.messages, ...additions].sort(byTimestamp)
          : contact.messages,
    };
  });

  return changed ? next : current;
}

function dayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

function dayGap(iso: string, now = new Date()): number {
  return dayNumber(now) - dayNumber(new Date(iso));
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : timeFormat.format(date);
}

/** Compact timestamp for the conversation list. */
export function formatListTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const gap = dayGap(iso);

  if (gap <= 0) return timeFormat.format(date);
  if (gap === 1) return "Yesterday";
  if (gap < 7) return weekdayShortFormat.format(date);
  if (date.getFullYear() !== new Date().getFullYear()) {
    return monthDayYearFormat.format(date);
  }
  return monthDayFormat.format(date);
}

export function formatDayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const gap = dayGap(iso);

  if (gap <= 0) return "Today";
  if (gap === 1) return "Yesterday";
  if (gap < 7) return weekdayLongFormat.format(date);
  return date.getFullYear() === new Date().getFullYear()
    ? monthDayFormat.format(date)
    : monthDayYearFormat.format(date);
}

export function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function previewOf(contact: Contact): string {
  const message = lastMessage(contact);
  if (!message) return "No messages yet";
  const singleLine = message.text.replace(/\s+/g, " ").trim();
  return message.from === "me" ? `You: ${singleLine}` : singleLine;
}
