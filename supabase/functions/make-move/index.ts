// Edge Function: make-move
//
// Deploy:  supabase functions deploy make-move        (see supabase/schema_games_v5.sql for the full steps)
//
// The app calls this instead of writing a position itself. The function identifies the caller from
// their JWT, replays the game on the server, rejects illegal moves, and only then asks the database
// to apply the (server-derived) result through the service-role-only `make_move_server` RPC.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { validateMove } from './validate.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Errors raised by make_move_server -> HTTP status + machine code for the client.
function mapDbError(message: string): { status: number; code: string } {
  if (/not your turn/i.test(message)) return { status: 409, code: 'NOT_YOUR_TURN' };
  if (/stale position/i.test(message)) return { status: 409, code: 'STALE_POSITION' };
  if (/not active/i.test(message)) return { status: 409, code: 'GAME_NOT_ACTIVE' };
  if (/not a participant/i.test(message)) return { status: 403, code: 'NOT_PARTICIPANT' };
  if (/not found/i.test(message)) return { status: 404, code: 'GAME_NOT_FOUND' };
  return { status: 500, code: 'DB_ERROR' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Who is calling? (the gateway already verified the JWT signature; this resolves the user)
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: 'Not signed in', code: 'UNAUTHENTICATED' }, 401);
    const userId = userData.user.id;

    const body = await req.json().catch(() => null);
    if (!body || typeof body.gameId !== 'string') return json({ error: 'gameId is required', code: 'BAD_REQUEST' }, 400);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: game, error: gameError } = await admin.from('games').select('*').eq('id', body.gameId).maybeSingle();
    if (gameError) return json({ error: 'Could not load the game', code: 'DB_ERROR' }, 500);
    if (!game) return json({ error: 'Game not found', code: 'GAME_NOT_FOUND' }, 404);

    const checked = validateMove(game, userId, body);
    if (!checked.ok) return json({ error: checked.message, code: checked.code }, checked.httpStatus);

    const { data: updated, error: rpcError } = await admin.rpc('make_move_server', {
      p_user_id: userId,
      p_game_id: body.gameId,
      p_expected_move_count: game.move_count,
      p_fen: checked.fen,
      p_pgn: checked.pgn,
      p_next_turn: checked.nextTurn,
      p_status: checked.status,
      p_result: checked.result,
      p_end_reason: checked.endReason,
    });
    if (rpcError) {
      const mapped = mapDbError(rpcError.message ?? '');
      return json({ error: rpcError.message, code: mapped.code }, mapped.status);
    }
    return json(updated);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error', code: 'SERVER_ERROR' }, 500);
  }
});
