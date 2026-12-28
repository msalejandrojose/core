export const INSTAGRAM_NOTIFIER = Symbol('INSTAGRAM_NOTIFIER');

/** Avisa a administración de que alguien necesita una persona. */
export interface InstagramNotifierPort {
  waiting(conversation: {
    id: string;
    who: string;
    reason: string;
  }): Promise<void>;
}
