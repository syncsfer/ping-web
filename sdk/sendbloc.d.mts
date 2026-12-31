export interface Person { id: string; address: string; username: string }
export interface Message {
  id: string;
  /** Pass this to send() to answer in the same chat. */
  chat: string;
  /** The group's name, or null in a chat with one person. */
  group: string | null;
  from: Person;
  mine: boolean;
  text: string;
  time: Date;
  file: { name: string; kind: 'photo' | 'voice' | 'video' | 'file'; size: number; download(): Promise<Uint8Array> } | null;
  replyTo: string | null;
  reply(text: string): Promise<Message>;
  react(emoji: string): Promise<void>;
}
export interface ChatInfo { chat: string; group: string | null; state: string; with?: Person }
export interface Request extends ChatInfo { from: Person; text: string; accept(): Promise<void>; block(): Promise<void> }
export interface Options {
  /** The wallet's 12 words. Keep them out of your code. */
  words: string;
  /** Where the encrypted history is kept. Default: ./sendbloc-data */
  folder?: string;
  /** Gives the wallet a short code, like helper.7k3f9-q2xma. */
  username?: string;
  /** Let anyone start a chat. Default: false, which fires "request" instead. */
  accept?: boolean;
  /** Also hand over messages from before this folder was first used. Default: false */
  history?: boolean;
}
export class SendBloc {
  private constructor();
  static newWallet(): string;
  static open(options: Options): Promise<SendBloc>;
  readonly online: boolean;
  readonly address: string;
  readonly code: string;
  readonly link: string;
  on(event: 'message', handler: (message: Message) => unknown): () => void;
  on(event: 'request', handler: (request: Request) => unknown): () => void;
  on(event: 'error', handler: (error: Error) => unknown): () => void;
  send(to: string, text: string, options?: { replyTo?: string }): Promise<Message>;
  sendFile(to: string, file: { name: string; bytes: Uint8Array } | { path: string; name?: string }): Promise<Message>;
  createGroup(name: string, people: string[]): Promise<string>;
  accept(chat: string): Promise<void>;
  block(chat: string): Promise<void>;
  chats(): ChatInfo[];
  messages(chat: string): Message[];
  clear(chat: string): Promise<void>;
  close(): Promise<void>;
}
