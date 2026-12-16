import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { BackupContentError, exportBackup, restoreBackup } from '../../data/backup';
import { deleteEverything } from '../../data/history';
import { getNightSetting, setNightSetting } from '../../data/settings';
import type { NightSetting } from '../../domain/night';
import { toDateTimeLocal } from '../../domain/plan';
import { BackupError, MIN_PASSPHRASE_LENGTH, type BackupErrorCode } from '../../lib/backupCrypto';
import { downloadTextFile } from '../../lib/download';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { HapticsSetting } from '../../components/HapticsSetting';
import { AppLockSettings } from '../lock/AppLockSettings';
import '../../styles/utility.css';

const NIGHT_OPTIONS = [
  { value: 'auto', label: 'Automatic, 10 pm to 6 am' },
  { value: 'off', label: 'Off' },
] as const satisfies readonly { value: NightSetting; label: string }[];

const RESTORE_ERRORS: Record<BackupErrorCode, string> = {
  'wrong-passphrase': 'That passphrase doesn’t open this backup.',
  'not-a-backup': 'That file isn’t a Mindspace backup.',
  unsupported: 'This backup was made by a different version of Mindspace and can’t be opened here.',
  'too-large': 'That file is too large to be a Mindspace backup.',
};

/** Backup, restore, night mode and deleting everything (spec M4, ADR 0008). */
export function DataScreen() {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const night = useLiveQuery(getNightSetting, []);

  return (
    <section className="screen data" aria-labelledby="data-title">
      <h1 id="data-title" ref={headingRef} tabIndex={-1}>
        Your data
      </h1>
      <p className="hint">Everything stays on this device unless you make a backup.</p>

      <section className="group" aria-labelledby="night-title">
        <h2 id="night-title">Night mode</h2>
        <p className="hint">
          Late at night, Mindspace dims and only saves. Sorting waits for the morning.
        </p>
        <ChoiceGroup
          legend="When to use night mode"
          options={NIGHT_OPTIONS}
          value={night ?? null}
          onChange={(v) => void setNightSetting(v)}
        />
      </section>

      <HapticsSetting />
      <AppLockSettings />
      <BackupSection />
      <RestoreSection />
      <StorageSection />
      <DeleteSection />
    </section>
  );
}

function BackupSection() {
  const passId = useId();
  const confirmId = useId();
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const long = pass.length >= MIN_PASSPHRASE_LENGTH;
  const same = pass === confirm;
  const ready = long && same && !busy;

  const backup = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const file = await exportBackup(pass);
      const name = `mindspace-backup-${toDateTimeLocal(new Date()).slice(0, 10)}.json`;
      if (!downloadTextFile(name, file, 'application/json')) throw new Error('download');
      setStatus({ ok: true, text: `Backup saved as ${name}.` });
      setPass('');
      setConfirm('');
    } catch {
      setStatus({ ok: false, text: 'Couldn’t make the backup. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="group" aria-labelledby="backup-title">
      <h2 id="backup-title">Back up</h2>
      <p className="hint">
        Saves an encrypted file you can keep anywhere. If you forget the passphrase, nobody can open
        this backup, including us.
      </p>
      <label htmlFor={passId} className="field-label">
        Passphrase (at least {MIN_PASSPHRASE_LENGTH} characters)
      </label>
      <input
        id={passId}
        className="text-input"
        type="password"
        autoComplete="new-password"
        value={pass}
        onChange={(e) => {
          setPass(e.target.value);
        }}
      />
      <label htmlFor={confirmId} className="field-label">
        Type it again
      </label>
      <input
        id={confirmId}
        className="text-input"
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => {
          setConfirm(e.target.value);
        }}
      />
      {confirm.length > 0 && !same && <p className="error">The passphrases don&rsquo;t match.</p>}
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          disabled={!ready}
          onClick={() => void backup()}
        >
          {busy ? 'Encrypting…' : 'Download encrypted backup'}
        </button>
      </div>
      {status && (
        <p className={status.ok ? 'hint' : 'error'} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}

function RestoreSection() {
  const fileId = useId();
  const passId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const restore = async () => {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const { added, skipped } = await restoreBackup(await file.text(), pass);
      const addedText = `Added ${String(added)} ${added === 1 ? 'unload' : 'unloads'}.`;
      const skippedText = skipped
        ? ` ${String(skipped)} ${skipped === 1 ? 'was' : 'were'} already here.`
        : '';
      setStatus({ ok: true, text: addedText + skippedText });
      setPass('');
    } catch (e) {
      const text =
        e instanceof BackupError
          ? RESTORE_ERRORS[e.code]
          : e instanceof BackupContentError
            ? 'This backup looks damaged, so nothing was restored.'
            : 'Couldn’t restore that backup. Nothing was changed.';
      setStatus({ ok: false, text });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="group" aria-labelledby="restore-title">
      <h2 id="restore-title">Restore</h2>
      <p className="hint">
        Adds anything from the backup that isn&rsquo;t already here. Nothing is overwritten.
      </p>
      <label htmlFor={fileId} className="field-label">
        Backup file
      </label>
      <input
        id={fileId}
        className="file-input"
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
        }}
      />
      <label htmlFor={passId} className="field-label">
        Its passphrase
      </label>
      <input
        id={passId}
        className="text-input"
        type="password"
        autoComplete="current-password"
        value={pass}
        onChange={(e) => {
          setPass(e.target.value);
        }}
      />
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          disabled={!file || pass.length === 0 || busy}
          onClick={() => void restore()}
        >
          {busy ? 'Restoring…' : 'Restore'}
        </button>
      </div>
      {status && (
        <p className={status.ok ? 'hint' : 'error'} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}

function StorageSection() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    const storage = 'storage' in navigator ? navigator.storage : undefined;
    storage
      ?.persisted()
      .then((p) => {
        if (!cancelled) setPersisted(p);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="group" aria-labelledby="storage-title">
      <h2 id="storage-title">Storage</h2>
      <p className="hint">
        {persisted
          ? 'Your browser has agreed to keep Mindspace’s data.'
          : 'Your browser may clear Mindspace’s data if this device runs low on space. A backup keeps it safe.'}
      </p>
    </section>
  );
}

function DeleteSection() {
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const removeAll = async () => {
    try {
      await deleteEverything();
      setStatus('Everything has been deleted.');
    } catch {
      setStatus('Couldn’t delete everything. Please try again.');
    }
    setConfirming(false);
  };

  return (
    <section className="group danger-zone" aria-labelledby="delete-title">
      <h2 id="delete-title">Delete everything</h2>
      {confirming ? (
        <div className="confirm confirm-panel" role="group" aria-label="Confirm delete everything">
          <p>
            This deletes every unload, thought, plan and setting on this device. It can&rsquo;t be
            undone. Make a backup first if you might want them.
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setConfirming(false);
              }}
            >
              Cancel
            </button>
            <button type="button" className="btn danger" onClick={() => void removeAll()}>
              Yes, delete everything
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="btn"
          onClick={() => {
            setStatus(null);
            setConfirming(true);
          }}
        >
          Delete everything
        </button>
      )}
      {status && (
        <p className="hint" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
