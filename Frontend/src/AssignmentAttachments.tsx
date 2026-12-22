import { useState, type FormEvent } from 'react';
import { del, downloadFile, upload, type Dto } from './api';
import { DeleteButton, Field, Notice } from './components';
import { FilePreview } from './FilePreview';
import { useAction } from './hooks';
import { asArray, formatDateTime } from './utils';

export function attachmentDownloadPath(attachment: Dto): string {
  return `/assignment-attachments/${attachment.id}/download`;
}

export function AssignmentAttachments({
  assignmentId,
  attachments,
  canEdit = false,
  reload,
}: {
  assignmentId: string;
  attachments: unknown;
  canEdit?: boolean;
  reload?: () => void;
}) {
  const action = useAction();
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const items = asArray(attachments);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    void action.run(async () => {
      const form = new FormData();
      form.append('file', file);
      if (title.trim()) form.append('title', title.trim());
      await upload(`/assignments/${assignmentId}/attachments`, form);
      setTitle('');
      setFile(null);
      reload?.();
    }, 'Attachment added.');
  };

  return (
    <section className="panel-card section-gap" aria-labelledby={`attachments-${assignmentId}`}>
      <div className="section-heading">
        <div>
          <h2 id={`attachments-${assignmentId}`}>Teacher attachments</h2>
          <p className="muted">Files and images from your teacher for this assignment.</p>
        </div>
        <span className="tag tag-gray">{items.length}</span>
      </div>
      <Notice error={action.error} notice={action.notice} />
      {items.length ? (
        <div className="stack">
          {items.map((attachment) => {
            const path = attachmentDownloadPath(attachment);
            const open = previewId === attachment.id;
            return (
              <article key={attachment.id} className="attachment-item">
                <div className="resource-row">
                  <span>
                    <strong>{attachment.title || attachment.fileName}</strong>{' '}
                    <span className="muted small">
                      {attachment.fileName}
                      {typeof attachment.sizeBytes === 'number' ? ` · ${Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB` : ''}
                      {attachment.createdAt ? ` · ${formatDateTime(attachment.createdAt)}` : ''}
                    </span>
                  </span>
                  <span className="form-actions">
                    <button type="button" className="btn btn-outline btn-small" aria-expanded={open}
                      onClick={() => setPreviewId(open ? null : attachment.id)}>
                      {open ? 'Hide preview' : 'Preview'}
                    </button>
                    <button type="button" className="btn btn-outline btn-small" disabled={action.busy}
                      onClick={() => void action.run(() => downloadFile(path, attachment.fileName ?? 'attachment'))}>
                      Download
                    </button>
                    {canEdit && (
                      <DeleteButton
                        confirmText={`Delete attachment "${attachment.title || attachment.fileName}"? Students will no longer see this file.`}
                        onConfirm={async (password) => {
                          await del(`/assignments/${assignmentId}/attachments/${attachment.id}`, password);
                          if (previewId === attachment.id) setPreviewId(null);
                          action.setNotice('Attachment deleted.');
                          reload?.();
                        }}
                      >
                        Delete
                      </DeleteButton>
                    )}
                  </span>
                </div>
                {open && (
                  <FilePreview
                    fileName={String(attachment.fileName ?? 'attachment')}
                    contentType={attachment.contentType}
                    downloadPath={path}
                  />
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="muted">No teacher attachments yet.</p>
      )}
      {canEdit && (
        <form className="inline-form section-gap" onSubmit={submit}>
          <Field label="Attachment title (optional)">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Starter file" />
          </Field>
          <Field label="File or image">
            <input type="file" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <button type="submit" className="btn btn-small" disabled={action.busy || !file}>
            {action.busy ? 'Uploading…' : 'Add attachment'}
          </button>
        </form>
      )}
    </section>
  );
}
