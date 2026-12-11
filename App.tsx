import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { BackHandler, Keyboard, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { AboutScreen } from './components/AboutScreen';
import { AuthScreen } from './components/AuthScreen';
import { BottomTabs, type TabKey } from './components/BottomTabs';
import { ChallengeFriendScreen } from './components/ChallengeFriendScreen';
import { ComputerGameScreen } from './components/ComputerGameScreen';
import { ComputerSetupScreen, type ComputerConfig } from './components/ComputerSetupScreen';
import { DeleteAccountScreen } from './components/DeleteAccountScreen';
import { EditProfileScreen } from './components/EditProfileScreen';
import { GameModeSelectScreen } from './components/GameModeSelectScreen';
import { GameScreen } from './components/GameScreen';
import { HistoryScreen } from './components/HistoryScreen';
import { HomeScreen } from './components/HomeScreen';
import { InboxScreen } from './components/InboxScreen';
import { LegalOverlay } from './components/LegalOverlay';
import { ProfileScreen } from './components/ProfileScreen';
import { QuickMatchScreen } from './components/QuickMatchScreen';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { ReplayScreen } from './components/ReplayScreen';
import { ScreenTransition } from './components/ScreenTransition';
import { SplashScreen } from './components/SplashScreen';
import { WebHeader, type NavKey } from './components/WebHeader';
import { boardTheme } from './constants/theme';
import type { LegalDocId } from './constants/legal';
import { runBackGuard } from './lib/backGuard';
import { remainingMsFor } from './lib/clock';
import { claimTimeout, fetchActiveGame, joinGame, type GameRow } from './lib/game';
import type { ReplayTarget } from './lib/history';
import { loadBoardStyle } from './lib/boardStyle';
import { listenForAuthLinks, listenForJoinLinks } from './lib/links';
import { clearInProgress, loadInProgress, type InProgressGame } from './lib/localGames';
import { ensureProfile, type Profile } from './lib/profile';
import { supabase } from './lib/supabase';
import { DEFAULT_TIME_CONTROL, type TimeControl } from './lib/timeControls';
import { usePowerSaver } from './lib/power';
import { useAppLifecycle } from './lib/useAppState';
import { useChallenges } from './lib/useChallenges';
import { useLayout, WEB_HEADER_HEIGHT } from './lib/useLayout';
import { useOnline } from './lib/useOnline';
import { Tap } from './components/Tap';
import { LearnHubScreen, LearnScreen, OpeningTrainerScreen, PuzzleScreen, prefetchLazyScreens } from './components/lazyScreens';
import { useDiscoveries } from './lib/discoveries';
import { EdgeSwipeBack } from './components/EdgeSwipeBack';
import { isStandalone, setupWebShell } from './lib/webShell';
import { useBrowserBack } from './lib/useBrowserBack';
import { useWebTitleAlert } from './lib/webTitle';
import { ThemeProvider, makeStyles, useTheme } from './lib/theme';

setupWebShell();

type Screen =
  | 'home'
  | 'modeSelect'
  | 'quickMatch'
  | 'challengeFriend'
  | 'inbox'
  | 'game'
  | 'profile'
  | 'computerSetup'
  | 'computerGame'
  | 'history'
  | 'replay'
  | 'editProfile'
  | 'about'
  | 'deleteAccount'
  | 'resetPassword'
  | 'auth'
  | 'learn'
  | 'library'
  | 'trainer'
  | 'puzzles';

// Screens that only make sense with an account (and a connection).
const ACCOUNT_SCREENS: Screen[] = ['quickMatch', 'challengeFriend', 'inbox', 'game', 'editProfile', 'resetPassword', 'deleteAccount'];
// Screens that use the whole browser width (the board layout manages its own columns).
const FULL_WIDTH_SCREENS: Screen[] = ['game', 'computerGame', 'replay', 'trainer', 'puzzles'];
// Screens with their own desktop layout (grids / columns). In the browser they get the wide page and centre themselves;
// the rest stay in the 720 px column. Nothing here affects phones.
const WEB_WIDE_SCREENS: Screen[] = [
  'home',
  'modeSelect',
  'quickMatch',
  'challengeFriend',
  'computerSetup',
  'learn',
  'library',
  'history',
  'profile',
  'editProfile',
  'about',
];

// Phone navigation: which bottom tab each screen belongs to, and where each tab lands.
const TAB_OF: Partial<Record<Screen, TabKey>> = {
  home: 'home',
  learn: 'learn',
  library: 'learn',
  trainer: 'learn',
  puzzles: 'learn',
  modeSelect: 'play',
  quickMatch: 'play',
  challengeFriend: 'play',
  computerSetup: 'play',
  inbox: 'play',
  history: 'history',
  replay: 'history',
  profile: 'profile',
  editProfile: 'profile',
  about: 'profile',
  deleteAccount: 'profile',
  resetPassword: 'profile',
};
const TAB_ROOT: Record<TabKey, Screen> = {
  home: 'home',
  play: 'modeSelect',
  learn: 'learn',
  history: 'history',
  profile: 'profile',
};
// Screens that take over the whole display: no bottom tabs (so a stray tap can't leave a live game).
const IMMERSIVE_SCREENS: Screen[] = ['game', 'computerGame', 'replay', 'trainer', 'puzzles'];

// If the session lookup hangs (offline with an expired token, flaky network), don't sit on the
// splash screen forever - fall through to sign-in / guest play. A real session that arrives
// later still comes in through the auth listener below.
const SESSION_CHECK_TIMEOUT_MS = 3500;

// Minimum time the splash/intro screen stays up, even if the session check resolves
// instantly - so the app always opens with a deliberate branding moment instead of an
// instant flash straight into Home for a signed-in user.
const MIN_SPLASH_MS = 900;

/** The whole app lives inside the theme provider (light by default, dark on request; see lib/theme.tsx). */
export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

/**
 * Floating notice banner. It is positioned from the very top of the screen, so on a phone it has to
 * add the status-bar height itself or it would sit underneath the clock and battery icons.
 */
function NoticeWrap({ style, offset, children }: { style: StyleProp<ViewStyle>; offset: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[style, { top: offset + insets.top }]} pointerEvents="box-none">
      {children}
    </View>
  );
}

function AppContent() {
  const colors = useTheme();
  const styles = useStyles();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [splashElapsed, setSplashElapsed] = useState(false);
  const [screen, setScreen] = useState<Screen>('home');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [activeGame, setActiveGame] = useState<{ gameId: string; playerColor: 'w' | 'b' } | null>(null);
  const [timeControl, setTimeControl] = useState<TimeControl>(DEFAULT_TIME_CONTROL);
  const [inboxFrom, setInboxFrom] = useState<Screen>('home');
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [computerConfig, setComputerConfig] = useState<ComputerConfig | null>(null);
  const [computerGameKey, setComputerGameKey] = useState(0);
  const { unlockedCount } = useDiscoveries();
  const [replayTarget, setReplayTarget] = useState<ReplayTarget | null>(null);
  const [replayBack, setReplayBack] = useState<Screen>('home');
  const [savedComputerGame, setSavedComputerGame] = useState<InProgressGame | null>(null);
  const [computerResume, setComputerResume] = useState<InProgressGame | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [passwordFrom, setPasswordFrom] = useState<'recovery' | 'settings'>('settings');
  // Privacy Policy / Terms / Community Rules / Credits, shown on top of whichever screen opened them.
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(null);
  const [deleteFrom, setDeleteFrom] = useState<'about' | 'editProfile'>('about');

  const layout = useLayout();
  const online = useOnline();
  const powerSaver = usePowerSaver();

  const screenRef = useRef<Screen>(screen);
  screenRef.current = screen;
  const inboxFromRef = useRef<Screen>(inboxFrom);
  inboxFromRef.current = inboxFrom;
  const replayBackRef = useRef<Screen>(replayBack);
  replayBackRef.current = replayBack;
  const passwordFromRef = useRef(passwordFrom);
  passwordFromRef.current = passwordFrom;
  const legalDocRef = useRef<LegalDocId | null>(legalDoc);
  legalDocRef.current = legalDoc;
  const deleteFromRef = useRef(deleteFrom);
  deleteFromRef.current = deleteFrom;
  const userId = session?.user.id;

  // Web: once the first page is up, fetch the Learn / Puzzles screens in the background (no-op on phones).
  useEffect(() => {
    const timer = setTimeout(prefetchLazyScreens, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const lookup = supabase.auth
      .getSession()
      .then(({ data }) => data.session)
      .catch(() => null);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), SESSION_CHECK_TIMEOUT_MS));
    Promise.race([lookup, timeout]).then((found) => {
      if (cancelled) return;
      if (found) setSession(found);
      setCheckingSession(false);
    });

    const splashTimer = setTimeout(() => setSplashElapsed(true), MIN_SPLASH_MS);

    // Only force the user back to Home on an actual sign-out. supabase-js also fires
    // this listener for background token refreshes (roughly every ~55 min) and a few
    // other internal events - resetting navigation on those would silently kick a
    // still-logged-in user out of whatever screen they're on, even mid-game.
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === 'SIGNED_OUT') {
        setActiveGame(null);
        setLegalDoc(null);
        setScreen('home');
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(splashTimer);
      listener.subscription.unsubscribe();
    };
  }, []);

  function enterGame(gameId: string, playerColor: 'w' | 'b') {
    setActiveGame({ gameId, playerColor });
    setScreen('game');
  }

  // After a restart, a phone call, or the OS closing the app: if I still have a running online game
  // (the server keeps both clocks ticking), put me straight back in it.
  const resumingRef = useRef(false);
  const resumeActiveGame = useCallback(async () => {
    if (!userId || resumingRef.current) return;
    const inLiveGame = () => (['game', 'computerGame'] as Screen[]).includes(screenRef.current);
    if (inLiveGame()) return;
    resumingRef.current = true;
    try {
      const g = await fetchActiveGame(userId);
      if (!g || inLiveGame()) return;
      const color: 'w' | 'b' = g.white_id === userId ? 'w' : 'b';
      const now = Date.now();
      const flagged: 'w' | 'b' | null =
        remainingMsFor('w', g, now) <= 0 ? 'w' : remainingMsFor('b', g, now) <= 0 ? 'b' : null;
      if (flagged) {
        // The clock already ran out while I was away: settle it instead of dropping me onto a dead board.
        try {
          await claimTimeout(g.id, flagged);
          return;
        } catch {
          // The server says it is not over after all (device clock skew) - fall through and rejoin.
        }
      }
      enterGame(g.id, color);
      setNotice('Welcome back — your game is still running.');
    } finally {
      resumingRef.current = false;
    }
  }, [userId]);

  useEffect(() => {
    if (!userId || !online || checkingSession || !splashElapsed) return;
    resumeActiveGame();
  }, [userId, online, checkingSession, splashElapsed, resumeActiveGame]);
  useAppLifecycle(() => {
    if (userId) resumeActiveGame();
  });

  // The unfinished game vs the computer (saved after every move) - offered as "Resume" on Home / Play.
  useEffect(() => {
    if (screen === 'computerGame') return;
    let cancelled = false;
    loadInProgress().then((g) => {
      if (!cancelled) setSavedComputerGame(g);
    });
    return () => {
      cancelled = true;
    };
  }, [screen]);

  // Hide the bottom tabs while the keyboard is open (they would float above it on Android).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setKeyboardVisible(true)
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboardVisible(false)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Android hardware / gesture back: step back through the app instead of closing it. Screens that
  // need to intercept it (a live game) register a guard (lib/backGuard.ts) that runs first.
  function goBack(): boolean {
    if (legalDocRef.current) {
      setLegalDoc(null);
      return true;
    }
    switch (screenRef.current) {
      case 'quickMatch':
      case 'challengeFriend':
      case 'computerSetup':
        setScreen('modeSelect');
        return true;
      case 'inbox':
        setScreen(inboxFromRef.current);
        return true;
      case 'replay':
        setScreen(replayBackRef.current);
        return true;
      case 'editProfile':
        setScreen('profile');
        return true;
      case 'about':
        setScreen('profile');
        return true;
      case 'deleteAccount':
        setScreen(deleteFromRef.current);
        return true;
      case 'auth':
        setScreen('home');
        return true;
      case 'resetPassword':
        setScreen(passwordFromRef.current === 'settings' ? 'editProfile' : 'home');
        return true;
      case 'modeSelect':
      case 'history':
      case 'profile':
      case 'learn':
        setScreen('home');
        return true;
      case 'library':
      case 'trainer':
      case 'puzzles':
        setScreen('learn');
        return true;
      case 'game':
      case 'computerGame':
        return true; // always handled by the screen's own guard; never exit the app mid-game
      default:
        return false; // Home: let Android close the app
    }
  }
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => runBackGuard() || goBackRef.current());
    return () => sub.remove();
  }, []);
  // Browsers: the swipe-back gesture / Back button walks back through the app's screens too.
  useBrowserBack(screen, () => runBackGuard() || goBackRef.current());
  // iPhone app (no system back gesture) and the installed web app (no browser chrome): draw our own edge swipe.
  const edgeSwipe = Platform.OS === 'ios' || isStandalone();

  // Pending challenges (received + sent). When a friend accepts a challenge I sent, take me
  // straight into the game - unless I'm already mid-game, which we never interrupt.
  const inbox = useChallenges(userId, (game: GameRow) => {
    if (screenRef.current === 'game') return;
    enterGame(game.id, game.white_id === userId ? 'w' : 'b');
  });

  // Browser tab title: "(2) Challenges" while the tab is in the background and friends are waiting for an answer.
  useWebTitleAlert('challenge', inbox.incoming.length > 0 ? `(${inbox.incoming.length}) Challenge${inbox.incoming.length > 1 ? 's' : ''}` : null);

  // Invite links / QR codes opened while the app is running (or that launched it).
  useEffect(() => {
    return listenForJoinLinks((code) => {
      setPendingJoinCode(code);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.history.replaceState({}, '', window.location.pathname);
      }
    });
  }, []);

  // Saved board theme (device setting).
  useEffect(() => {
    loadBoardStyle();
  }, []);

  // Password-reset and email-confirmation links (from Supabase emails) opened on this device.
  useEffect(() => {
    return listenForAuthLinks(async (link) => {
      if (link.kind === 'error') {
        setNotice(link.message);
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: link.accessToken,
        refresh_token: link.refreshToken,
      });
      if (error) {
        setNotice('That link is invalid or has expired. Request a new one.');
        return;
      }
      if (link.kind === 'recovery') {
        setPasswordFrom('recovery');
        setScreen('resetPassword');
      } else {
        setNotice('Email confirmed — you’re signed in.');
      }
    });
  }, []);

  // Once signed in, act on a pending invite: join the room and jump into the game.
  useEffect(() => {
    if (!pendingJoinCode || checkingSession) return;
    if (!userId) {
      setNotice('Sign in to join your friend’s game.');
      setScreen('auth');
      return;
    }
    const code = pendingJoinCode;
    setPendingJoinCode(null);
    if (screenRef.current === 'game') {
      setNotice('Finish your current game before joining another.');
      return;
    }
    joinGame(code)
      .then((game) => enterGame(game.id, game.white_id === userId ? 'w' : 'b'))
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Could not join that game.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJoinCode, userId, checkingSession]);

  // Signed in (or confirmed via an emailed link) while on the sign-in screen -> back to Home.
  useEffect(() => {
    if (userId && screenRef.current === 'auth') setScreen('home');
  }, [userId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    // Normally the profile was created during sign-up; if it is missing (older account / sign-up hiccup) make it now.
    const wanted =
      (session?.user.user_metadata?.username as string | undefined) ?? session?.user.email?.split('@')[0] ?? 'player';
    ensureProfile(userId, wanted).then((result) => {
      if (!cancelled) setProfile(result);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const displayName =
    profile?.username ??
    (session?.user.user_metadata?.username as string | undefined) ??
    session?.user.email?.split('@')[0] ??
    'Guest';

  const signedIn = Boolean(session);

  function handleSignOut() {
    if (session) supabase.auth.signOut();
    setActiveGame(null);
    setScreen('home');
  }

  // The app always opens on the intro, then Home - signed in or not. Signing in is optional and
  // opens its own screen from the "Sign in" buttons (or when an online-only feature needs it).
  function goSignIn() {
    setScreen('auth');
  }

  function goHome() {
    setScreen('home');
  }

  function openInbox(from: Screen) {
    setInboxFrom(from);
    setScreen('inbox');
  }

  function openReplay(target: ReplayTarget, back: Screen) {
    setReplayTarget(target);
    setReplayBack(back);
    setScreen('replay');
  }

  function startComputer(config: ComputerConfig) {
    clearInProgress(); // a new game replaces any saved unfinished one
    setSavedComputerGame(null);
    setComputerResume(null);
    setComputerConfig(config);
    setComputerGameKey((k) => k + 1);
    setScreen('computerGame');
  }

  function resumeComputer() {
    if (!savedComputerGame) return;
    setComputerResume(savedComputerGame);
    setComputerConfig({ level: savedComputerGame.level, color: savedComputerGame.playerColor });
    setComputerGameKey((k) => k + 1);
    setScreen('computerGame');
  }

  // "Play on" from the opening trainer: carry the position into a game against Zeno.
  function playOnFromTrainer(pgn: string, side: 'w' | 'b') {
    clearInProgress();
    setSavedComputerGame(null);
    setComputerResume({ pgn, level: 'medium', playerColor: side, startedAt: Date.now(), moves: 0 });
    setComputerConfig({ level: 'medium', color: side });
    setComputerGameKey((k) => k + 1);
    setScreen('computerGame');
  }

  function selectTab(tab: TabKey) {
    setScreen(TAB_ROOT[tab]);
  }

  // Online-only screens need an account; fall back to Home if we somehow land on one without it.
  const currentScreen: Screen =
    (ACCOUNT_SCREENS.includes(screen) && !userId) || (screen === 'auth' && userId) ? 'home' : screen;
  const showSplash = checkingSession || !splashElapsed;

  function renderHome() {
    return (
      <HomeScreen
        onPlay={() => setScreen('modeSelect')}
        onPlayComputer={() => setScreen('computerSetup')}
        onHistory={() => setScreen('history')}
        displayName={displayName}
        onProfile={() => setScreen('profile')}
        onInbox={userId ? () => openInbox('home') : undefined}
        pendingChallenges={inbox.incoming.length}
        signedIn={signedIn}
        online={online}
        onSignIn={goSignIn}
        savedComputerGame={savedComputerGame}
        onResumeComputer={resumeComputer}
        onOpenLibrary={() => setScreen('learn')}
        unlockedCount={unlockedCount}
      />
    );
  }

  let content;
  if (showSplash) {
    content = <SplashScreen />;
  } else if (currentScreen === 'auth') {
    content = <AuthScreen onPlayOffline={goHome} onBack={goHome} online={online} onOpenLegal={setLegalDoc} />;
  } else if (currentScreen === 'home') {
    content = renderHome();
  } else if (currentScreen === 'profile') {
    content = (
      <ProfileScreen
        onSignOut={handleSignOut}
        onHistory={() => setScreen('history')}
        displayName={displayName}
        email={session?.user.email}
        rating={profile?.rating ?? 1200}
        guest={!signedIn}
        onSignIn={goSignIn}
        userId={userId}
        online={online}
        country={profile?.country}
        avatarColor={profile?.avatar_color}
        onEditProfile={() => setScreen('editProfile')}
        onAbout={() => setScreen('about')}
      />
    );
  } else if (currentScreen === 'about') {
    content = (
      <AboutScreen
        onBack={() => setScreen('profile')}
        onOpenDoc={setLegalDoc}
        onDeleteAccount={
          userId
            ? () => {
                setDeleteFrom('about');
                setScreen('deleteAccount');
              }
            : undefined
        }
      />
    );
  } else if (currentScreen === 'deleteAccount') {
    content = (
      <DeleteAccountScreen
        username={displayName}
        online={online}
        onBack={() => setScreen(deleteFrom)}
        onDeleted={() => {
          setNotice('Your account was deleted.');
          setActiveGame(null);
          setSession(null);
          setScreen('home');
        }}
      />
    );
  } else if (currentScreen === 'editProfile') {
    content = (
      <EditProfileScreen
        profile={profile}
        email={session?.user.email}
        online={online}
        onBack={() => setScreen('profile')}
        onSaved={setProfile}
        onChangePassword={() => {
          setPasswordFrom('settings');
          setScreen('resetPassword');
        }}
        onDeleteAccount={() => {
          setDeleteFrom('editProfile');
          setScreen('deleteAccount');
        }}
      />
    );
  } else if (currentScreen === 'resetPassword') {
    content = (
      <ResetPasswordScreen
        mode={passwordFrom}
        online={online}
        onBack={passwordFrom === 'settings' ? () => setScreen('editProfile') : undefined}
        onDone={() => {
          setNotice('Password updated.');
          setScreen(passwordFrom === 'settings' ? 'editProfile' : 'home');
        }}
      />
    );
  } else if (currentScreen === 'modeSelect') {
    content = (
      <GameModeSelectScreen
        onQuickMatch={() => setScreen('quickMatch')}
        onChallengeFriend={() => setScreen('challengeFriend')}
        onPlayComputer={() => setScreen('computerSetup')}
        onlineAvailable={signedIn && online}
        onlineHint={!signedIn ? 'Sign in to play online' : 'Needs an internet connection'}
        onSignInRequired={!signedIn ? goSignIn : undefined}
      />
    );
  } else if (currentScreen === 'computerSetup') {
    content = (
      <ComputerSetupScreen
        onBack={() => setScreen('modeSelect')}
        onStart={startComputer}
        online={online}
        savedGame={savedComputerGame}
        onResume={resumeComputer}
      />
    );
  } else if (currentScreen === 'computerGame' && computerConfig) {
    content = (
      <ComputerGameScreen
        key={computerGameKey}
        level={computerConfig.level}
        playerColor={computerConfig.color}
        playerName={displayName || 'You'}
        playerRating={signedIn ? profile?.rating : undefined}
        resume={computerResume}
        onLeave={() => setNotice('Game saved — resume it anytime from Home.')}
        onExit={goHome}
        onNewGame={() => setScreen('computerSetup')}
        onReview={(target) => openReplay(target, 'home')}
      />
    );
  } else if (currentScreen === 'history') {
    content = (
      <HistoryScreen
        userId={userId}
        myName={displayName || 'You'}
        myRating={profile?.rating}
        online={online}
        onReplay={(target) => openReplay(target, 'history')}
      />
    );
  } else if (currentScreen === 'replay' && replayTarget) {
    content = <ReplayScreen target={replayTarget} onBack={() => setScreen(replayBack)} />;
  } else if (currentScreen === 'quickMatch') {
    content = (
      <QuickMatchScreen
        onBack={() => setScreen('modeSelect')}
        userId={userId}
        timeControl={timeControl}
        onTimeControlChange={setTimeControl}
        onGameReady={enterGame}
      />
    );
  } else if (currentScreen === 'challengeFriend') {
    content = (
      <ChallengeFriendScreen
        onBack={() => setScreen('modeSelect')}
        userId={userId}
        timeControl={timeControl}
        onTimeControlChange={setTimeControl}
        inbox={inbox}
        onOpenInbox={() => openInbox('challengeFriend')}
        onGameReady={enterGame}
      />
    );
  } else if (currentScreen === 'learn') {
    content = (
      <LearnHubScreen
        onBack={goHome}
        onOpenTrainer={() => setScreen('trainer')}
        onOpenPuzzles={() => setScreen('puzzles')}
        onOpenLibrary={() => setScreen('library')}
        onPlayZeno={() => setScreen('computerSetup')}
      />
    );
  } else if (currentScreen === 'library') {
    content = <LearnScreen onBack={() => setScreen('learn')} onPlayComputer={() => setScreen('computerSetup')} />;
  } else if (currentScreen === 'trainer') {
    content = <OpeningTrainerScreen onBack={() => setScreen('learn')} onPlayOn={playOnFromTrainer} />;
  } else if (currentScreen === 'puzzles') {
    content = <PuzzleScreen onBack={() => setScreen('learn')} />;
  } else if (currentScreen === 'inbox') {
    content = (
      <InboxScreen onBack={() => setScreen(inboxFrom)} userId={userId} inbox={inbox} onGameReady={enterGame} />
    );
  } else if (currentScreen === 'game') {
    content = (
      <GameScreen
        onExit={() => {
          setActiveGame(null);
          setScreen('home');
        }}
        selfName={displayName || 'You'}
        selfRating={profile?.rating ?? 1200}
        selfId={userId}
        selfAvatarColor={profile?.avatar_color}
        gameId={activeGame?.gameId}
        playerColor={activeGame?.playerColor}
        online={online}
        onReview={(target) => openReplay(target, 'home')}
      />
    );
  } else {
    // Defensive: a screen whose data is missing (e.g. replay without a game) goes Home.
    content = renderHome();
  }

  // Browser at tablet width or wider: top navigation bar + centered page. Phones (native and
  // narrow browser windows) keep the full-screen app layout exactly as before.
  const showHeader = layout.shell && !showSplash;
  const activeNav: NavKey =
    currentScreen === 'home'
      ? 'home'
      : ['learn', 'library', 'trainer', 'puzzles'].includes(currentScreen)
        ? 'learn'
        : currentScreen === 'history' || currentScreen === 'replay'
        ? 'history'
        : ['modeSelect', 'quickMatch', 'challengeFriend', 'computerSetup', 'computerGame', 'game'].includes(currentScreen)
          ? 'play'
          : 'none';
  const navLocked = currentScreen === 'game' || currentScreen === 'computerGame';

  // Phones (native, and narrow browser windows): bottom tab bar, except on screens that own the display.
  const showTabs =
    !layout.shell &&
    !showSplash &&
    currentScreen !== 'auth' &&
    !IMMERSIVE_SCREENS.includes(currentScreen) &&
    !keyboardVisible;

  const pageStyle =
    layout.shell && !FULL_WIDTH_SCREENS.includes(currentScreen)
      ? [styles.page, { maxWidth: WEB_WIDE_SCREENS.includes(currentScreen) ? 1280 : 720, paddingTop: currentScreen === 'home' ? 0 : 20 }]
      : styles.page;

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <SafeAreaView style={[styles.container, showSplash && styles.containerSplash]} edges={['top', 'bottom']}>
          {showHeader && (
            <WebHeader
              active={activeNav}
              displayName={displayName}
              signedIn={signedIn}
              online={online}
              locked={navLocked}
              pendingChallenges={inbox.incoming.length}
              onHome={goHome}
              onPlay={() => setScreen('modeSelect')}
              onLearn={() => setScreen('learn')}
              onHistory={() => setScreen('history')}
              onInbox={userId ? () => openInbox('home') : undefined}
              onProfile={() => setScreen('profile')}
              onSignIn={goSignIn}
            />
          )}
          {/* Web only: landmarks so screen-reader users can jump to the page content / navigation. */}
          <View style={pageStyle} role={Platform.OS === 'web' ? 'main' : undefined}>
            <ScreenTransition screenKey={showSplash ? 'splash' : currentScreen} disabled={powerSaver}>
              {content}
            </ScreenTransition>
          </View>
          {showTabs &&
            (() => {
              const tabs = (
                <BottomTabs
                  active={TAB_OF[currentScreen] ?? null}
                  onSelect={selectTab}
                  playBadge={inbox.incoming.length}
                  signedIn={signedIn}
                />
              );
              return Platform.OS === 'web' ? (
                <View role="navigation" aria-label="Main">
                  {tabs}
                </View>
              ) : (
                tabs
              );
            })()}
          {legalDoc && !showSplash && (
            <LegalOverlay doc={legalDoc} onClose={() => setLegalDoc(null)} onOpenDoc={setLegalDoc} />
          )}
          {edgeSwipe && !layout.shell && !showSplash && currentScreen !== 'home' && (
            <EdgeSwipeBack
              onBack={() => {
                runBackGuard() || goBackRef.current();
              }}
            />
          )}
          {notice && (
            <NoticeWrap style={styles.noticeWrap} offset={showHeader ? WEB_HEADER_HEIGHT + 12 : 12}>
              <Tap style={styles.notice} onPress={() => setNotice(null)}>
                <Text style={styles.noticeText}>{notice}</Text>
              </Tap>
            </NoticeWrap>
          )}
          <StatusBar style={showSplash || colors.isDark ? 'light' : 'dark'} />
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.bg },
  // The intro screen keeps the dark brand colour in both themes (it matches the app icon and the phone's own splash).
  containerSplash: { backgroundColor: boardTheme.background },
  page: { flex: 1, width: '100%', alignSelf: 'center' },
  noticeWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16 },
  notice: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  noticeText: { color: colors.onAccent, fontWeight: '700', fontSize: 13, textAlign: 'center' },
}));
