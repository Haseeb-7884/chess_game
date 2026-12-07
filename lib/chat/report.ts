// "Report this player": sends the reason plus the last few things they sent to our own server (table public.reports,
// function public.report_user in supabase/schema_social_v7.sql) so a person can review it. Messages are not stored
// anywhere else, so this is the only copy - and it exists only when the player chooses to report.
import { supabase } from '../supabase';

export const REPORT_REASONS = [
  { id: 'abuse', label: 'Abuse or harassment' },
  { id: 'inappropriate', label: 'Inappropriate language' },
  { id: 'spam', label: 'Spam or advertising' },
  { id: 'other', label: 'Something else' },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

export function isReportReason(x: unknown): x is ReportReason {
  return REPORT_REASONS.some((r) => r.id === x);
}

/** The last things they said, joined and cut to a size the server accepts. */
export function buildReportContext(lines: string[]): string {
  return lines.join(' | ').slice(0, 600);
}

export async function reportPlayer(args: { gameId: string; reportedId: string; reason: ReportReason; recent: string[] }): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('report_user', {
      p_game_id: args.gameId,
      p_reported_id: args.reportedId,
      p_reason: args.reason,
      p_context: buildReportContext(args.recent),
    });
    return !error;
  } catch {
    return false;
  }
}
