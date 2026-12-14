import { useCallback, useRef, useState } from 'react';
import type { PendingSourceAction } from './ConfirmReplaceModal';

export function useGuardedSourceAction(params: {
  hasGenerated: boolean;
  hasExportedCurrent: boolean;
  isBusy: boolean;
  onBusyNotice: (msg: string) => void;
  onExportPng: () => Promise<boolean> | boolean;
  onExportVideo: () => Promise<void> | void;
}) {
  const {
    hasGenerated,
    hasExportedCurrent,
    isBusy,
    onBusyNotice,
    onExportPng,
    onExportVideo,
  } = params;

  const [pendingAction, setPendingAction] = useState<PendingSourceAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Keep latest live flags inside refs so window drop/paste callbacks never use stale closures
  const flagsRef = useRef({ hasGenerated, hasExportedCurrent, isBusy });
  flagsRef.current = { hasGenerated, hasExportedCurrent, isBusy };

  const requestAction = useCallback(
    (action: PendingSourceAction) => {
      const cur = flagsRef.current;
      if (cur.isBusy) {
        onBusyNotice('Espera a que termine la operación actual antes de cambiar de imagen.');
        return;
      }
      if (cur.hasGenerated && !cur.hasExportedCurrent) {
        setPendingAction(action);
        return;
      }
      void action.execute();
    },
    [onBusyNotice],
  );

  const handleCancel = useCallback(() => {
    if (!confirmBusy) setPendingAction(null);
  }, [confirmBusy]);

  const handleDiscardAndContinue = useCallback(async () => {
    if (!pendingAction || confirmBusy) return;
    const act = pendingAction;
    setConfirmBusy(true);
    setPendingAction(null);
    try {
      await act.execute();
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmBusy, pendingAction]);

  const handleSavePngAndContinue = useCallback(async () => {
    if (!pendingAction || confirmBusy) return;
    const act = pendingAction;
    setConfirmBusy(true);
    try {
      const ok = await onExportPng();
      setPendingAction(null);
      if (ok) {
        await act.execute();
      }
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmBusy, onExportPng, pendingAction]);

  const handleExportVideoInstead = useCallback(() => {
    if (confirmBusy) return;
    setPendingAction(null);
    void onExportVideo();
  }, [confirmBusy, onExportVideo]);

  return {
    pendingAction,
    confirmBusy,
    requestAction,
    handleCancel,
    handleDiscardAndContinue,
    handleSavePngAndContinue,
    handleExportVideoInstead,
  };
}
