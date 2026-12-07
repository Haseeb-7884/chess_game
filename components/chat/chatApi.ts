import type { SendResult } from '../../lib/chat/session';
import type { ReportReason } from '../../lib/chat/report';

/** What the chat screens can ask for. Built once by useMatchChat, which also saves settings and shows notices. */
export type ChatApi = {
  sendEmoji: (id: string) => Promise<SendResult>;
  sendPhrase: (id: string) => Promise<SendResult>;
  sendText: (text: string) => Promise<SendResult>;
  setTyped: (on: boolean) => void;
  setMuted: (on: boolean) => void;
  setFilter: (on: boolean) => void;
  report: (reason: ReportReason) => Promise<boolean>;
  canReport: boolean;
  /** A short message to show (e.g. "Slow down a little."), or null. */
  notice: string | null;
};
