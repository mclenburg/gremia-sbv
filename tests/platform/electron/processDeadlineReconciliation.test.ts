import { describe, expect, it, vi } from 'vitest';
import { trustedIpcEvent } from '../../helpers/trustedIpcEvent.js';
import { IPC_CHANNELS } from '../../../electron/ipc/channels';
import { registerSecurityIpc } from '../../../electron/ipc/securityIpc';
import { reconcileProcessDeadlines } from '../../../electron/processDeadlineReconciliation';

type Handler = (event: object, ...args: unknown[]) => Promise<unknown>;

function registerWith(unlockResult: object) {
  const handlers = new Map<string, Handler>();
  const ipcMain = { handle: (channel: string, handler: Handler) => handlers.set(channel, handler) };
  const afterUnlock = vi.fn();
  registerSecurityIpc(ipcMain as never, { unlock: vi.fn(async () => unlockResult) } as never, { afterUnlock });
  return { unlock: () => handlers.get(IPC_CHANNELS.securityUnlock)?.(trustedIpcEvent(ipcMain), 'passwort'), afterUnlock };
}

describe('Fristabgleich nach dem Entsperren', () => {
  it('startet den Abgleich nur nach erfolgreichem Entsperren', async () => {
    const success = registerWith({ ok: true, unlocked: true });
    await expect(success.unlock()).resolves.toEqual({ ok: true, unlocked: true });
    expect(success.afterUnlock).toHaveBeenCalledTimes(1);

    const failure = registerWith({ ok: false, unlocked: false, error: 'Passwort falsch' });
    await failure.unlock();
    expect(failure.afterUnlock).not.toHaveBeenCalled();
  });

  it('gleicht alle Module ab, auch wenn eines fehlschlägt, und protokolliert nur Modul und Fehlerart', () => {
    const calls: string[] = [];
    const log = { warn: vi.fn() };
    const service = (name: string, fail = false) => () => ({
      reconcileDeadlines: () => {
        calls.push(name);
        if (fail) throw new TypeError('Max Mustermann');
      },
    });

    reconcileProcessDeadlines({
      termination: service('termination', true),
      equalization: service('equalization'),
      prevention: service('prevention'),
      bem: service('bem'),
      participation: service('participation'),
      workplaceAccommodation: service('workplaceAccommodation'),
    } as never, log);

    expect(calls).toEqual(['termination', 'equalization', 'prevention', 'bem', 'participation', 'workplaceAccommodation']);
    expect(log.warn).toHaveBeenCalledWith('Gremia.SBV process deadline reconciliation failed (module=termination)', 'TypeError');
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('Mustermann');
  });
});
