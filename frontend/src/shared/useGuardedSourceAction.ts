import { useCallback, useRef, useState } from 'react';
import type { PendingSourceAction } from './ConfirmReplaceModal';

export function useGuardedSourceAction(params: {
  hasGenerated: boolean;
  hasExportedCurrent: boolean;
  isBusy: boolean;
  onBusyNotice: (msg: string) => void;
  onExportPng: () => Promise<boolean> | boolean;
  onExportVideo: () => Promise<void> | void;
  onErrorNotice?: (err: unknown) => void;
}) {
  const {
    hasGenerated,
    hasExportedCurrent,
    isBusy,
    onBusyNotice,
    onExportPng,
    onExportVideo,
    onErrorNotice,
  } = params;

  const [pendingAction, setPendingAction] = useState<PendingSourceAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Store latest flags and callbacks in refs so drop/paste listeners stay stable across 60fps playback ticks
  const latestRef = useRef({
    hasGenerated,
    hasExportedCurrent,
    isBusy,
    onBusyNotice,
    onExportPng,
    onExportVideo,
    onErrorNotice,
  });
  latestRef.current = {
    hasGenerated,
    hasExportedCurrent,
    isBusy,
    onBusyNotice,
    onExportPng,
    onExportVideo,
    onErrorNotice,
  };

  const reportError = (err: unknown) => {
    const cb = latestRef.current.onErrorNotice;
    if (cb) {
      cb(err);
    } else {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la carga de imagen.';
      latestRef.current.onBusyNotice(msg);
    }
  };

  const confirmBusyRef = useRef(false);
  confirmBusyRef.current = confirmBusy;

  const requestAction = useCallback((action: PendingSourceAction): Promise<void> => {
    const cur = latestRef.current;
    if (cur.isBusy || confirmBusyRef.current) {
      cur.onBusyNotice('Espera a que termine la operación actual antes de cambiar de imagen.');
      return Promise.resolve();
    }
    if (cur.hasGenerated && !cur.hasExportedCurrent) {
      setPendingAction(action);
      return Promise.resolve();
    }
    return Promise.resolve(action.execute()).catch((err) => {
      reportError(err);
    });
  }, []);

  const handleCancel = useCallback(() => {
    if (!confirmBusy) setPendingAction(null);
  }, [confirmBusy]);

  const handleDiscardAndContinue = useCallback(async () => {
    if (!pendingAction || confirmBusy) return;
    const act = pendingAction;
    setConfirmBusy(true);
    try {
      await act.execute();
      setPendingAction(null);
    } catch (err) {
      reportError(err);
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmBusy, pendingAction]);

  const handleSavePngAndContinue = useCallback(async () => {
    if (!pendingAction || confirmBusy) return;
    const act = pendingAction;
    setConfirmBusy(true);
    try {
      const ok = await latestRef.current.onExportPng();
      if (!ok) {
        return;
      }
      setPendingAction(null);
      await act.execute();
    } catch (err) {
      reportError(err);
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmBusy, pendingAction]);

  const handleExportVideoInstead = useCallback(() => {
    if (confirmBusy) return;
    setPendingAction(null);
    Promise.resolve(latestRef.current.onExportVideo()).catch((err) => {
      reportError(err);
    });
  }, [confirmBusy]);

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
