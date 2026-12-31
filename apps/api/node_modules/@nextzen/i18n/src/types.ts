import type { en } from './locales/en.js';

/** Same shape as the English messages, every leaf a string. */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof en>;

/** "auth.sendCode" | "errors.network" | … — every valid translation key. */
type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Paths<Messages>;

export type Locale = 'hi' | 'en';
export type Vars = Record<string, string | number>;
