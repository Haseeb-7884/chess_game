// The "what happens when the player taps" logic, shared by the docked panel and the floating window: the
// permission why-screen / settings dialog, the "more options" menu, turning voice & video off and on, blocking.
import { useState } from 'react';
import { reportPlayer, type ReportReason } from '../../lib/chat/report';
import { afterModalClose } from '../../lib/modalSwap';
import { loadMediaPrefs, saveMediaPrefs, type MediaPrefs } from '../../lib/media/prefs';
import type { MediaSession } from '../../lib/media/session';
import type { PermissionKind, ToggleResultLike } from './panelTypes';
import { ReportDialog } from '../chat/ChatMenu';
import { MediaMenu, PermissionDialog } from './MediaDialogs';

type DialogState = { kind: PermissionKind; type: 'rationale' | 'settings' } | null;

export function useMediaActions(session: MediaSession, opponentId?: string | null, gameId?: string | null) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);

  async function handleResult(kind: PermissionKind, r: ToggleResultLike) {
    if (r.status === 'needs_rationale') setDialog({ kind, type: 'rationale' });
    else if (r.status === 'needs_settings') setDialog({ kind, type: 'settings' });
  }

  async function onToggle(kind: PermissionKind) {
    await handleResult(kind, await session.toggle(kind));
  }

  async function onDialogConfirm() {
    const d = dialog;
    setDialog(null);
    if (!d) return;
    if (d.type === 'settings') {
      await session.openSettings();
      return;
    }
    await handleResult(d.kind, await session.confirmRationale(d.kind));
  }

  function onDialogCancel() {
    const d = dialog;
    setDialog(null);
    if (d?.type === 'rationale') session.declineRationale(d.kind);
  }

  async function changePrefs(change: (p: MediaPrefs) => MediaPrefs) {
    saveMediaPrefs(change(await loadMediaPrefs()));
  }

  function turnOff() {
    session.setStandby(false);
    changePrefs((p) => ({ ...p, standby: false }));
  }
  function turnOn() {
    session.setStandby(true);
    changePrefs((p) => ({ ...p, standby: true }));
  }
  function toggleMute() {
    session.setRemoteAudioMuted(!session.getState().remoteAudioMuted);
  }
  function toggleBlock() {
    const next = !session.isBlocked();
    session.setBlocked(next, true);
    if (opponentId) {
      changePrefs((p) => ({
        ...p,
        blocked: next ? Array.from(new Set([...p.blocked, opponentId])) : p.blocked.filter((id) => id !== opponentId),
      }));
    }
  }

  // Reporting (Google Play expects it wherever live video from another player is shown). Same server function as the chat.
  const canReport = !!opponentId && !!gameId;
  function openReport() {
    setMenu(false);
    afterModalClose(() => setReporting(true));
  }
  async function submitReport(reason: ReportReason): Promise<boolean> {
    if (!opponentId || !gameId) return false;
    return reportPlayer({ gameId, reportedId: opponentId, reason, recent: ['(reported from the voice & video menu)'] });
  }

  return { dialog, menu, setMenu, reporting, setReporting, canReport, openReport, submitReport, onToggle, onDialogConfirm, onDialogCancel, turnOff, turnOn, toggleMute, toggleBlock };
}

export type MediaActions = ReturnType<typeof useMediaActions>;

/** The two modal dialogs the actions can open. Render once per panel / window. */
export function MediaOverlays({
  actions,
  opponentName,
  canBlock,
  remoteMuted,
  blocked,
}: {
  actions: MediaActions;
  opponentName: string;
  canBlock: boolean;
  remoteMuted: boolean;
  blocked: boolean;
}) {
  return (
    <>
      {actions.dialog && (
        <PermissionDialog
          kind={actions.dialog.kind}
          type={actions.dialog.type}
          opponentName={opponentName}
          onCancel={actions.onDialogCancel}
          onConfirm={actions.onDialogConfirm}
        />
      )}
      {actions.menu && (
        <MediaMenu
          opponentName={opponentName}
          remoteMuted={remoteMuted}
          blocked={blocked}
          canBlock={canBlock}
          canReport={actions.canReport}
          onReport={actions.openReport}
          onToggleMute={actions.toggleMute}
          onToggleBlock={actions.toggleBlock}
          onTurnOff={actions.turnOff}
          onClose={() => actions.setMenu(false)}
        />
      )}
      {actions.reporting && (
        <ReportDialog opponentName={opponentName} onSubmit={actions.submitReport} onClose={() => actions.setReporting(false)} />
      )}
    </>
  );
}
