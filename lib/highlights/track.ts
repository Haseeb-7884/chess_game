// Counts shares as a growth metric (table public.share_events, function public.record_share in
// supabase/schema_social_v8.sql). Best effort: no network, signed out, or the SQL not run yet - all silently ignored, so
// sharing never depends on it. Stores only the share target, the kind of moment and the card size.
import { supabase } from '../supabase';
import type { ShareTarget } from './caption';

export async function recordShare(target: ShareTarget, moment: string, format: 'post' | 'story'): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('record_share', { p_target: target, p_moment: moment, p_format: format });
    return !error;
  } catch {
    return false;
  }
}
