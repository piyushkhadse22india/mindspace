import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { describedByError, FieldError } from '../../components/FieldError';
import { BackupContentError, exportBackup, restoreBackupFile } from '../../data/backup';
import { deleteEverything } from '../../data/history';
import {
  getCompanionName,
  getCompanionTouch,
  getNightSetting,
  getWorryTime,
  setNightSetting,
} from '../../data/settings';
import type { NightSetting } from '../../domain/night';
import { toDateTimeLocal } from '../../domain/plan';
import { describeWorryTime } from '../../domain/worryTime';
import { BackupError, MIN_PASSPHRASE_LENGTH, type BackupErrorCode } from '../../lib/backupCrypto';
import { downloadTextFile } from '../../lib/download';
import { loadHapticsPreference } from '../../lib/haptics';
import { useScreenStart } from '../../lib/useScreenStart';
import { ComfortSettings } from '../../components/ComfortSettings';
import { AppLockSettings } from '../lock/AppLockSettings';
import { useLockStatus } from '../lock/useLockStatus';
import { CompanionNameSetting } from './CompanionNameSetting';
import { setAppearance, useAppearance, type Appearance } from '../../lib/appearance';
import { SettingRow, useKeepRowOpen } from './SettingRow';
import { WorryTimeSetting } from './WorryTimeSetting';
import '../../styles/utility.css';

/** A form on GitHub, opened only by a tap: Mindspace itself sends nothing (docs/privacy). */
const REPORT_URL =
  'https://github.com/piyushkhadse22india/mindspace/issues/new?template=problem.yml';

const NIGHT_OPTIONS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'off', label: 'Off' },
] as const satisfies readonly { value: NightSetting; label: string }[];

const APPEARANCE_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'device', label: 'Match device' },
] as const satisfies readonly { value: Appearance; label: string }[];

const RESTORE_ERRORS: Record<BackupErrorCode, string> = {
  'wrong-passphrase': 'That passphrase doesn’t open this backup.',
  'not-a-backup': 'That file isn’t a Mindspace backup.',
  unsupported: 'This backup was made by a different version of Mindspace and can’t be opened here.',
  'too-large': 'That file is too large to be a Mindspace backup.',
};

/** What is on under "Touch and vibration", in a word or two. */
async function readComfort(): Promise<string> {
  const [touch, vibration] = await Promise.all([
    getCompanionTouch().catch(() => true),
    loadHapticsPreference(),
  ]);
  if (touch) return vibration ? 'Both on' : 'Touch on';
  return vibration ? 'Vibration on' : 'Off';
}

/** App lock, backup, comfort and deleting everything, as rows that open (spec M4, ADR 0008, U10). */
export function DataScreen({
  onErased,
  onPlay,
}: {
  onErased?: () => void;
  /** Opens the play screen (R28); absent once the safety question has come up. */
  onPlay?: () => void;
}) {
  const headingRef = useScreenStart();
  const lock = useLockStatus();
  const night = useLiveQuery(getNightSetting, []);
  const appearance = useAppearance();
  const companionName = useLiveQuery(getCompanionName, []);
  const comfort = useLiveQuery(readComfort, []);
  const worryTime = useLiveQuery(getWorryTime, []);
  const [deleted, setDeleted] = useState('');

  return (
    <section className="screen data" aria-labelledby="data-title">
      <h1 id="data-title" ref={headingRef} tabIndex={-1}>
        Settings
      </h1>
      <p className="hint">Everything stays on this device unless you make a backup.</p>

      <SettingsGroup title="Keep it safe" note={<StorageNote />}>
        <SettingRow
          title="App lock"
          state={lock === 'unlocked' ? 'On' : lock === 'disabled' ? 'Off' : undefined}
        >
          <AppLockSettings />
        </SettingRow>
        <SettingRow title="Back up">
          <BackupForm />
        </SettingRow>
        <SettingRow title="Restore a backup">
          <RestoreForm />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Make it yours">
        <SettingRow
          title="Worry time"
          state={
            worryTime === undefined
              ? undefined
              : worryTime === null
                ? 'Off'
                : describeWorryTime(worryTime)
          }
        >
          <WorryTimeSetting />
        </SettingRow>
        <SettingRow
          title="Your companion"
          state={companionName === undefined ? undefined : (companionName ?? 'No name')}
        >
          <CompanionNameSetting {...(onPlay ? { onPlay } : {})} />
        </SettingRow>
        <SettingRow
          title="Appearance"
          state={APPEARANCE_OPTIONS.find((o) => o.value === appearance)?.label}
        >
          <p className="hint">In night mode, Mindspace is always dark.</p>
          <ChoiceGroup
            legend="Light or dark"
            options={APPEARANCE_OPTIONS}
            value={appearance}
            onChange={setAppearance}
          />
        </SettingRow>
        <SettingRow title="Night mode" state={NIGHT_OPTIONS.find((o) => o.value === night)?.label}>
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
        </SettingRow>
        <SettingRow title="Touch and vibration" state={comfort}>
          <ComfortSettings />
        </SettingRow>
        <SettingRow title="Put something down fast">
          <p className="hint">
            Add Mindspace to your home screen. Press and hold its icon to put something down fast.
            On Android you can also share text to Mindspace.
          </p>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Start over">
        <SettingRow title="Delete everything" danger>
          {(close) => (
            <DeleteConfirm
              onErased={onErased}
              onDone={(result) => {
                setDeleted(result);
                close();
              }}
            />
          )}
        </SettingRow>
      </SettingsGroup>
      {/* Outside the row, which closes; mounted before it has anything to say (WCAG 4.1.3). */}
      <p className="hint live-slot" role="status">
        {deleted}
      </p>
      <p className="hint report">
        Something not working?{' '}
        <a href={REPORT_URL} target="_blank" rel="noopener noreferrer">
          Report it on GitHub
        </a>
        . Reports are public, so leave out anything private.
      </p>
    </section>
  );
}

function SettingsGroup({
  title,
  note,
  children,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="settings" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {note}
      <div className="settings-card">{children}</div>
    </section>
  );
}

function BackupForm() {
  const passId = useId();
  const confirmId = useId();
  const mismatchId = useId();
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  useKeepRowOpen(busy);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const long = pass.length >= MIN_PASSPHRASE_LENGTH;
  const same = pass === confirm;
  const ready = long && same && !busy;
  const mismatch = confirm.length > 0 && !same ? 'The passphrases don’t match.' : null;

  const backup = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const { file, leftOut } = await exportBackup(pass);
      const name = `mindspace-backup-${toDateTimeLocal(new Date()).slice(0, 10)}.json`;
      if (!downloadTextFile(name, file, 'application/json')) throw new Error('download');
      const damaged =
        leftOut === 0
          ? ''
          : ` ${String(leftOut)} damaged ${leftOut === 1 ? 'entry' : 'entries'} couldn’t be saved in full.`;
      setStatus({ ok: true, text: `Backup saved as ${name}.${damaged}` });
      setPass('');
      setConfirm('');
    } catch {
      setStatus({ ok: false, text: 'Couldn’t make the backup. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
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
    </>
  );
}

function RestoreForm() {
  const fileId = useId();
  const fileLabelId = useId();
  const passId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  useKeepRowOpen(busy);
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
    <>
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
    </>
  );
}

/** Always in view, never behind a row: the one thing here that could lose somebody's words. */
function StorageNote() {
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
    <p className="hint">
      {persisted
        ? 'Your browser has agreed to keep Mindspace’s data.'
        : 'Your browser may clear Mindspace’s data if this device runs low on space. A backup keeps it safe.'}
    </p>
  );
}

function DeleteConfirm({
  onErased,
  onDone,
}: {
  onErased?: (() => void) | undefined;
  onDone: (result: string) => void;
}) {
  const warningId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Focus goes to Cancel, the safe choice, and the group's description reads the warning with it.
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const removeAll = async () => {
    try {
      await deleteEverything();
      onErased?.();
      onDone('Everything has been deleted.');
    } catch {
      onDone('Couldn’t delete everything. Please try again.');
    }
  };

  return (
    <div
      className="confirm confirm-panel"
      role="group"
      aria-label="Confirm delete everything"
      aria-describedby={warningId}
    >
      <p id={warningId}>
        This deletes every entry, with its thoughts, steps and plans, and every setting on this
        device, including your safety plan. It can&rsquo;t be undone. Make a backup first if you
        might want them.
      </p>
      <div className="actions">
        <button
          ref={cancelRef}
          type="button"
          className="btn"
          onClick={() => {
            onDone('');
          }}
        >
          Cancel
        </button>
        <button type="button" className="btn danger" onClick={() => void removeAll()}>
          Yes, delete everything
        </button>
      </div>
    </div>
  );
}
