import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useRef, useState } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { describedByError, FieldError } from '../../components/FieldError';
import { BackupContentError, exportBackup, restoreBackupFile } from '../../data/backup';
import { deleteEverything } from '../../data/history';
import { getNightSetting, setNightSetting } from '../../data/settings';
import type { NightSetting } from '../../domain/night';
import { toDateTimeLocal } from '../../domain/plan';
import { BackupError, MIN_PASSPHRASE_LENGTH, type BackupErrorCode } from '../../lib/backupCrypto';
import { downloadTextFile } from '../../lib/download';
import { useFocusOnMount } from '../../lib/useFocusOnMount';
import { ComfortSettings } from '../../components/ComfortSettings';
import { useFocusAfterRender } from '../../components/useFocusAfterRender';
import { AppLockSettings } from '../lock/AppLockSettings';
import { CompanionNameSetting } from './CompanionNameSetting';
import '../../styles/utility.css';

const NIGHT_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'off', label: 'Off' },
] as const satisfies readonly { value: NightSetting; label: string }[];

const RESTORE_ERRORS: Record<BackupErrorCode, string> = {
  'wrong-passphrase': 'That passphrase doesn’t open this backup.',
  'not-a-backup': 'That file isn’t a Mindspace backup.',
  unsupported: 'This backup was made by a different version of Mindspace and can’t be opened here.',
  'too-large': 'That file is too large to be a Mindspace backup.',
};

/** The companion's name, night mode, backup, restore and deleting everything (spec M4, ADR 0008). */
export function DataScreen() {
  const headingRef = useFocusOnMount<HTMLHeadingElement>();
  const night = useLiveQuery(getNightSetting, []);

  return (
    <section className="screen data" aria-labelledby="data-title">
      <h1 id="data-title" ref={headingRef} tabIndex={-1}>
        Your data
      </h1>
      <p className="hint">Everything stays on this device unless you make a backup.</p>

      <CompanionNameSetting />

      <section className="group" aria-labelledby="night-title">
        <h2 id="night-title">Night mode</h2>
        <p className="hint">
          Late at night (10 pm to 6 am), Mindspace dims and only saves. Sorting waits for the
          morning.
        </p>
        <ChoiceGroup
          legend="When to use night mode"
          options={NIGHT_OPTIONS}
          value={night ?? null}
          onChange={(v) => void setNightSetting(v)}
        />
      </section>

      <ComfortSettings />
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
  const mismatchId = useId();
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const long = pass.length >= MIN_PASSPHRASE_LENGTH;
  const same = pass === confirm;
  const ready = long && same && !busy;
  const mismatch = confirm.length > 0 && !same ? 'The passphrases don’t match.' : null;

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
        {...describedByError(mismatchId, mismatch)}
      />
      <FieldError id={mismatchId} message={mismatch} />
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
      {/* Mounted before it has anything to say, so the result is announced (WCAG 4.1.3). */}
      <p className={`${status?.ok === false ? 'error' : 'hint'} live-slot`} role="status">
        {status?.text ?? ''}
      </p>
    </section>
  );
}

function RestoreSection() {
  const fileId = useId();
  const fileLabelId = useId();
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
      const { added, skipped } = await restoreBackupFile(file, pass);
      const addedText = `Added ${String(added)} ${added === 1 ? 'entry' : 'entries'}.`;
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
      <label id={fileLabelId} htmlFor={fileId} className="field-label">
        Backup file
      </label>
      {/* The real file input lies over a D button, so the browser's own text never shows. */}
      <div className="file-picker">
        <span className="file-picker-control">
          <input
            id={fileId}
            className="file-input"
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
            }}
          />
          <span className="btn small" aria-hidden="true">
            Choose backup file
          </span>
        </span>
        <span className="file-picker-name" aria-hidden="true">
          {file ? file.name : 'No file yet'}
        </span>
      </div>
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
      {/* Mounted before it has anything to say, so the result is announced (WCAG 4.1.3). */}
      <p className={`${status?.ok === false ? 'error' : 'hint'} live-slot`} role="status">
        {status?.text ?? ''}
      </p>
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
  const openRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Focus follows the panel: Cancel (the safe choice) when it opens, the button when it closes.
  const focusAfterRender = useFocusAfterRender();

  const close = () => {
    focusAfterRender(openRef);
    setConfirming(false);
  };

  const removeAll = async () => {
    try {
      await deleteEverything();
      setStatus('Everything has been deleted.');
    } catch {
      setStatus('Couldn’t delete everything. Please try again.');
    }
    close();
  };

  return (
    <section className="group danger-zone" aria-labelledby="delete-title">
      <h2 id="delete-title">Start over</h2>
      {confirming ? (
        <div className="confirm confirm-panel" role="group" aria-label="Confirm delete everything">
          <p>
            This deletes every entry, with its thoughts, steps and plans, and every setting on this
            device, including your safety plan. It can&rsquo;t be undone. Make a backup first if you
            might want them.
          </p>
          <div className="actions">
            <button ref={cancelRef} type="button" className="btn" onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn danger" onClick={() => void removeAll()}>
              Yes, delete everything
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={openRef}
          type="button"
          className="btn"
          onClick={() => {
            setStatus(null);
            focusAfterRender(cancelRef);
            setConfirming(true);
          }}
        >
          Delete everything
        </button>
      )}
      <p className="hint live-slot" role="status">
        {status ?? ''}
      </p>
    </section>
  );
}
