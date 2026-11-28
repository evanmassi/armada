import { useState, type CSSProperties, type FormEvent } from 'react';
import { notifyError } from '@renderer/app/stores/notificationStore';
import { ToneIcon } from '@renderer/shared/ui/components/ToneIcon';
import { DIALOG_EXIT_MS, useDialogPresence } from '@renderer/shared/ui/hooks/useDialogPresence';
import { useRepositoryCloning } from '../../../hooks/useRepositoryCloning';
import { parseGitHubRepositoryLink } from '../../../model/gitHubRepositoryLink';

const TITLE_ID = 'clone-repository-dialog-title';

interface CloneRepositoryDialogProps {
  isOpen: boolean;
  onClose(): void;
  onCloned(cwd: string): void;
}

export function CloneRepositoryDialog({ isOpen, onClose, onCloned }: CloneRepositoryDialogProps) {
  const { dialogRef, isShown, isLeaving, backdropDismissProps } = useDialogPresence(isOpen);
  const [link, setLink] = useState('');
  const [wasOpen, setWasOpen] = useState(isOpen);
  const cloneRepository = useRepositoryCloning(onCloned);
  const repository = parseGitHubRepositoryLink(link);
  const hasLink = link.trim() !== '';

  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setLink('');
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!repository) return;
    onClose();
    cloneRepository(repository).catch(notifyError);
  };

  return (
    <dialog
      ref={dialogRef}
      className="hud-dialog clone-repository-dialog tone-plate"
      style={{ '--notice-exit': `${DIALOG_EXIT_MS}ms` } as CSSProperties}
      data-tone="info"
      data-leaving={isLeaving || undefined}
      aria-labelledby={TITLE_ID}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      {...backdropDismissProps(onClose)}
    >
      {isShown && (
        <form className="py-4 pr-[18px] pl-5" onSubmit={submit}>
          <h2 id={TITLE_ID} className="readout tone-text mb-3 flex items-center gap-2 text-[12px]">
            <ToneIcon tone="info" />
            Clone a GitHub repo
          </h2>
          <input
            type="text"
            className="w-full border-b border-edge-strong bg-transparent px-1 py-1 text-[14px] text-fg placeholder:text-muted focus:border-accent focus:outline-none"
            placeholder="https://github.com/owner/repo"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            aria-label="GitHub repo link"
            spellCheck={false}
            autoFocus
          />
          <div role="status">
            {hasLink && (
              <p className="tone-plate mt-3 flex items-center gap-2 py-1.5 pr-2 pl-3 text-[13px]" data-tone={repository ? 'success' : 'warning'}>
                <ToneIcon tone={repository ? 'success' : 'warning'} />
                <span className="tone-text">{repository ? `Clones ${repository.owner}/${repository.name}` : 'Not a GitHub repo'}</span>
              </p>
            )}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="readout hud-button text-muted" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="readout hud-button tone-text" data-tone="info" disabled={!repository || isLeaving}>
              Clone
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
