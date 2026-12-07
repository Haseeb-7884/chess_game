// Edge Function: media-token
//
// Deploy:  supabase functions deploy media-token
// Secrets: supabase secrets set LIVEKIT_URL=wss://<your-project>.livekit.cloud LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=...
// (full steps: supabase/MEDIA_SETUP.md)
//
// What it does: hands a signed-in player a short-lived pass to the voice & video room of THEIR live game.
//  - It identifies the caller from their JWT, then reads ONE row of `games` (4 columns, as the caller, so the normal
//    row-level security applies) to confirm they are a player of that game and the game is active.
//  - It writes nothing, stores nothing, and the video / voice never touches Supabase: it travels between the two phones
//    through LiveKit's WebRTC servers. Moves and clocks are completely separate (make-move).
//  - The pass only allows camera + microphone + small data messages, in that one room, for at most 2 people.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AccessToken, RoomConfiguration, TrackSource } from 'npm:livekit-server-sdk@2';
import { decideAccess, isUuid, Throttle } from './access.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const throttle = new Throttle(40, 60_000); // 40 passes / minute / player is far more than a real game needs

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
    // 501 = "not set up here": the app treats it as "voice & video unavailable" and stops asking.
    if (!livekitUrl || !apiKey || !apiSecret) {
      return json({ error: 'Voice & video is not set up on this server', code: 'MEDIA_NOT_CONFIGURED' }, 501);
    }

    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: 'Not signed in', code: 'UNAUTHENTICATED' }, 401);
    const userId = userData.user.id;

    if (!throttle.allow(userId, Date.now())) return json({ error: 'Slow down', code: 'RATE_LIMITED' }, 429);

    const body = await req.json().catch(() => null);
    if (!body || !isUuid(body.gameId)) return json({ error: 'gameId is required', code: 'BAD_REQUEST' }, 400);

    // Read as the caller: row-level security already hides games the caller is not part of.
    const { data: game, error: gameError } = await userClient
      .from('games')
      .select('id, white_id, black_id, status')
      .eq('id', body.gameId)
      .maybeSingle();
    if (gameError) return json({ error: 'Could not check the game', code: 'DB_ERROR' }, 500);

    const access = decideAccess(game, userId);
    if (!access.ok) return json({ error: access.message, code: access.code }, access.status);

    const token = new AccessToken(apiKey, apiSecret, { identity: userId, ttl: '15m' });
    token.addGrant({
      roomJoin: true,
      room: access.room,
      canSubscribe: true,
      canPublish: true,
      canPublishData: true,
      canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE], // no screen sharing
      canUpdateOwnMetadata: false,
    });
    // The room is created on first join, holds at most the two players, and cleans itself up after they leave.
    token.roomConfig = new RoomConfiguration({ maxParticipants: 2, emptyTimeout: 120, departureTimeout: 30 });

    return json({ token: await token.toJwt(), url: livekitUrl });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error', code: 'SERVER_ERROR' }, 500);
  }
});
