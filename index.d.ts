export type ChatType = 'private' | 'group';
export type ContentType = 'text' | 'image' | 'video' | 'audio' | 'file' | 'unknown';
export type AttachmentType = 'image' | 'video' | 'audio' | 'file';

export interface MessageAttachment {
  type: AttachmentType;
  id?: string;
  url?: string;
  name?: string;
  mimeType?: string;
  size?: number;
}

export interface IMOMessage {
  id: string;
  chatId: string;
  chatType: ChatType;
  senderId: string;
  contentType: ContentType;
  text?: string;
  timestamp?: string | number;
  replyTo?: string;
  attachments?: readonly Readonly<MessageAttachment>[];
}

export type MessageMiddleware = (message: Readonly<IMOMessage>) => IMOMessage | null | undefined;

export interface SessionEnvelope<T extends Record<string, unknown> = Record<string, unknown>> {
  version: number;
  createdAt: string;
  data: T;
}

export interface TransportContext<TSession extends Record<string, unknown> = Record<string, unknown>> {
  session: TSession;
  emit(event: string, payload?: unknown): void;
}

export interface HoonIMOTransport {
  connect(context: TransportContext): void | Promise<void>;
  sendMessage?(to: string, text: string, options?: SendMessageOptions): unknown | Promise<unknown>;
  disconnect?(): void | Promise<void>;
  sendTypingIndicator?(chatId: string): unknown | Promise<unknown>;
  markAsRead?(chatId: string, messageId: string): unknown | Promise<unknown>;
  setMessageReaction?(chatId: string, messageId: string, emoji: string): unknown | Promise<unknown>;
  editMessage?(chatId: string, messageId: string, text: string): unknown | Promise<unknown>;
  unsendMessage?(chatId: string, messageId: string): unknown | Promise<unknown>;
  capabilities?: { attachments?: boolean };
}

export interface SessionStore {
  load(): SessionEnvelope | null | undefined | Promise<SessionEnvelope | null | undefined>;
  save(session: SessionEnvelope): void | Promise<void>;
}

export interface ReconnectOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitter?: number;
}

export interface DeduplicationOptions {
  maxSize?: number;
  ttlMs?: number;
}

export interface SendMessageOptions {
  replyTo?: string | null;
  attachments?: MessageAttachment[];
  [key: string]: unknown;
}

export interface HoonIMOOptions {
  transport?: HoonIMOTransport;
  session?: SessionEnvelope;
  sessionStore?: SessionStore;
  reconnect?: boolean | ReconnectOptions;
  deduplicate?: boolean | DeduplicationOptions;
}

export interface WaitForMessageOptions {
  filter?: (message: IMOMessage) => boolean;
  timeout?: number;
  signal?: {
    aborted: boolean;
    addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
    removeEventListener(type: 'abort', listener: () => void): void;
  };
}

export interface MessageCollectorOptions {
  filter?: (message: IMOMessage) => boolean;
  max?: number;
  time?: number;
  idle?: number;
}

export class MessageCollector {
  constructor(client: HoonIMO, options?: MessageCollectorOptions);
  readonly collected: IMOMessage[];
  readonly ended: boolean;
  on(event: 'collect', listener: (message: IMOMessage) => void): this;
  on(event: 'end', listener: (messages: IMOMessage[], reason: string) => void): this;
  on(event: 'collector_error', listener: (error: Error) => void): this;
  once(event: 'collect', listener: (message: IMOMessage) => void): this;
  once(event: 'end', listener: (messages: IMOMessage[], reason: string) => void): this;
  off(event: string, listener: (...args: any[]) => void): this;
  stop(reason?: string): void;
}

export class HoonIMOContext {
  constructor(client: HoonIMO, chatId: string);
  readonly chatId: string;
  getCapabilities(): Readonly<Record<string, boolean>>;
  sendTypingIndicator(): Promise<unknown>;
  markAsRead(messageId: string): Promise<unknown>;
  setMessageReaction(messageId: string, emoji: string): Promise<unknown>;
  editMessage(messageId: string, text: string): Promise<unknown>;
  unsendMessage(messageId: string): Promise<unknown>;
  sendMessage(text: string, options?: SendMessageOptions): Promise<unknown>;
  onMessage(handler: (message: IMOMessage) => void): () => void;
  waitForMessage(options?: WaitForMessageOptions): Promise<IMOMessage>;
  createMessageCollector(options?: MessageCollectorOptions): MessageCollector;
}

export class HoonIMO {
  constructor(options?: HoonIMOOptions);
  readonly ready: boolean;
  readonly state: 'idle' | 'connecting' | 'ready' | 'disconnecting' | 'reconnecting';
  on(event: string, listener: (...args: any[]) => void): this;
  once(event: string, listener: (...args: any[]) => void): this;
  off(event: string, listener: (...args: any[]) => void): this;
  emit(event: string, ...args: any[]): boolean;
  onMessage(handler: (message: IMOMessage) => void): () => void;
  useMessageMiddleware(middleware: MessageMiddleware): () => boolean;
  forChat(chatId: string): HoonIMOContext;
  createMessageCollector(options?: MessageCollectorOptions): MessageCollector;
  getCapabilities(): Readonly<Record<string, boolean>>;
  sendTypingIndicator(chatId: string): Promise<unknown>;
  markAsRead(chatId: string, messageId: string): Promise<unknown>;
  setMessageReaction(chatId: string, messageId: string, emoji: string): Promise<unknown>;
  editMessage(chatId: string, messageId: string, text: string): Promise<unknown>;
  unsendMessage(chatId: string, messageId: string): Promise<unknown>;
  waitForMessage(options?: WaitForMessageOptions): Promise<IMOMessage>;
  connect(): Promise<void>;
  sendMessage(to: string, text: string, options?: SendMessageOptions): Promise<unknown>;
  getSession(): SessionEnvelope;
  disconnect(): Promise<void>;
}

export interface TessaEvent {
  type: 'message';
  threadID: string;
  senderID: string;
  userID: string;
  author: string;
  body: string;
  messageID: string;
  isGroup: boolean;
  timestamp: number;
  replyTo?: string;
  attachments?: Array<Record<string, unknown>>;
}

export interface TessaAdapter {
  emitter: {
    on(event: string, listener: (...args: any[]) => void): unknown;
    off(event: string, listener: (...args: any[]) => void): unknown;
    removeAllListeners(): unknown;
    emit(event: string, ...args: any[]): boolean;
  };
  getCurrentUserID(): string;
  readonly currentUserID: string;
  getCapabilities(): Readonly<Record<string, boolean>>;
  sendTypingIndicator(threadID: string): Promise<unknown>;
  markAsRead(threadID: string, messageID: string): Promise<unknown>;
  setMessageReaction(threadID: string, messageID: string, emoji: string): Promise<unknown>;
  editMessage(threadID: string, messageID: string, text: string): Promise<unknown>;
  unsendMessage(threadID: string, messageID: string): Promise<unknown>;
  listenMqtt(callback: (error: Error | null, event?: TessaEvent) => void): { stop(): void };
  sendMessage(form: string | Record<string, unknown>, threadID: string, callback?: (error: Error | null, result?: unknown) => void): Promise<unknown>;
  disconnectListener(): void;
}

export function makeTessaAdapter(client: HoonIMO, options?: { userId?: string }): TessaAdapter;
export function toTessaEvent(message: IMOMessage, ownUserId?: string): TessaEvent;
export function normalizeMessage(payload: unknown): Readonly<IMOMessage>;
export const SESSION_VERSION: number;
export function exportSession<T extends Record<string, unknown>>(data?: T): SessionEnvelope<T>;
export function importSession<T extends Record<string, unknown>>(session: SessionEnvelope<T>): T;


export const IMO_WEB_URL: 'https://web.imo.im/';

export interface IMOWebSessionOptions {
  /** Persistent local browser profile directory. Contains sensitive login state. */
  userDataDir: string;
  /** Playwright module injection, primarily useful for tests or custom installations. */
  playwright?: {
    chromium: {
      launchPersistentContext(userDataDir: string, options: Record<string, unknown>): Promise<{
        pages(): Array<{
          goto(url: string, options?: Record<string, unknown>): Promise<unknown>;
          waitForSelector(selector: string, options?: Record<string, unknown>): Promise<unknown>;
        }>;
        newPage(): Promise<{
          goto(url: string, options?: Record<string, unknown>): Promise<unknown>;
          waitForSelector(selector: string, options?: Record<string, unknown>): Promise<unknown>;
        }>;
        close(): Promise<void>;
      }>;
    };
  };
  /** Browser launch options. The launcher always forces headless:false. */
  launchOptions?: Record<string, unknown>;
  headless?: false;
}

export interface IMOWebSession {
  /** Visible Playwright page; login is completed manually by scanning IMO's QR code. */
  page: {
    goto(url: string, options?: Record<string, unknown>): Promise<unknown>;
    waitForSelector(selector: string, options?: Record<string, unknown>): Promise<unknown>;
  };
  context: unknown;
  /** Waits for a selector that the maintainer has manually verified on the logged-in UI. */
  waitForLogin(selector: string, options?: { timeout?: number }): Promise<unknown>;
  /** Closes the browser but intentionally preserves the persistent profile. */
  close(): Promise<void>;
}

/**
 * Opens IMO Web in a visible persistent Chromium profile for manual QR login.
 * This is a browser bootstrap helper only; it does not automate messages or access private APIs.
 */
export function launchIMOWebSession(options: IMOWebSessionOptions): Promise<IMOWebSession>;
