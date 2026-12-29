export const DEFAULT_TITLE = 'New chat';
export const MAX_CONVERSATIONS = 50;
export const MAX_MESSAGES = 200;
export const LEGACY_CONVERSATION_ID = 'conv-legacy';

export interface StoredMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string;
  mode: 'chat' | 'agent';
  timestamp: string;
  contextFiles?: string[];
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: StoredMessage[];
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export function titleFromMessage(text: string): string {
  const first = text.split('\n').find((l) => l.trim()) ?? '';
  const clean = first.replace(/\s+/g, ' ').trim();
  if (!clean) return DEFAULT_TITLE;
  return clean.length > 48 ? `${clean.slice(0, 47)}…` : clean;
}

export function createConversation(list: Conversation[], id: string, now: string): Conversation[] {
  return [{ id, title: DEFAULT_TITLE, createdAt: now, updatedAt: now, messages: [] }, ...list];
}

export function migrateLegacyChat(
  conversations: Conversation[],
  legacy: StoredMessage[],
  now: string
): { conversations: Conversation[]; legacy: StoredMessage[] } {
  if (conversations.length > 0 || legacy.length === 0) return { conversations, legacy };
  const last = legacy[legacy.length - 1].timestamp || now;
  return {
    conversations: [
      { id: LEGACY_CONVERSATION_ID, title: 'Previous chat', createdAt: legacy[0].timestamp || now, updatedAt: last, messages: legacy.slice(-MAX_MESSAGES) },
    ],
    legacy: [],
  };
}

export function appendMessage(list: Conversation[], id: string, message: StoredMessage, now: string): Conversation[] {
  if (!list.some((c) => c.id === id)) throw new Error('Conversation not found.');
  return list.map((c) => {
    if (c.id !== id) return c;
    const title = c.title === DEFAULT_TITLE && message.role === 'user' ? titleFromMessage(message.content) : c.title;
    return { ...c, title, updatedAt: now, messages: [...c.messages, message].slice(-MAX_MESSAGES) };
  });
}

export function renameConversation(list: Conversation[], id: string, title: string): Conversation[] {
  const clean = title.trim().slice(0, 80) || DEFAULT_TITLE;
  return list.map((c) => (c.id === id ? { ...c, title: clean } : c));
}

export function deleteConversation(list: Conversation[], id: string): Conversation[] {
  return list.filter((c) => c.id !== id);
}

export function pruneConversations(list: Conversation[], max = MAX_CONVERSATIONS): Conversation[] {
  if (list.length <= max) return list;
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, max);
}

export function summarize(list: Conversation[]): ConversationSummary[] {
  return [...list]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((c) => ({ id: c.id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt, messageCount: c.messages.length }));
}
