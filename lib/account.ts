// Deleting your own account (Google Play requires this inside the app). The work happens on the server in
// public.delete_my_account() (supabase/schema_account_v9.sql): it ends any running game, then removes the account, and
// the database cascades that to the profile, games, challenges, reports and share counts of that player.
import { LEGAL_META } from '../constants/legal';
import { supabase } from './supabase';

export type DeleteResult = { ok: true } | { ok: false; message: string };

const NOT_SET_UP = /could not find the function|does not exist|PGRST202|42883/i;

export async function deleteMyAccount(): Promise<DeleteResult> {
  try {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      if (NOT_SET_UP.test(`${error.code ?? ''} ${error.message ?? ''}`)) {
        return {
          ok: false,
          message: __DEV__
            ? 'Account deletion is not set up on the server yet: run supabase/schema_account_v9.sql in the Supabase SQL editor.'
            : `Account deletion is not available right now. Email ${LEGAL_META.supportEmail} and we will delete your account for you.`,
        };
      }
      return { ok: false, message: 'We couldn’t delete your account. Check your connection and try again.' };
    }
  } catch {
    return { ok: false, message: 'We couldn’t reach the server. Check your connection and try again.' };
  }
  // The account no longer exists on the server: just clear the saved sign-in on this device.
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    /* nothing left to do - the session is useless without its user */
  }
  return { ok: true };
}
