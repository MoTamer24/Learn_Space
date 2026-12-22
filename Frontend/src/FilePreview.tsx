import { useEffect, useState } from 'react';
import { fetchBlob } from './api';
import { ErrorBox, Loading } from './components';
import { errorMessage } from './utils';

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'xml', 'html', 'css', 'js', 'jsx', 'ts', 'tsx',
  'cs', 'java', 'py', 'c', 'cpp', 'h', 'hpp', 'sql', 'sh', 'yml', 'yaml', 'log',
]);

export function FilePreview({
  fileName,
  contentType,
  downloadPath,
}: {
  fileName: string;
  contentType?: string;
  downloadPath: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const type = String(contentType ?? '').toLowerCase();
  const kind = extension === 'pdf' || type === 'application/pdf' ? 'pdf'
    : type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension) ? 'image'
    : extension === 'docx' ? 'docx'
    : type.startsWith('text/') || TEXT_EXTENSIONS.has(extension) ? 'text'
    : 'unsupported';

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setText(null);
    setUrl(null);
    if (kind === 'unsupported') {
      setLoading(false);
      return;
    }
    fetchBlob(downloadPath)
      .then(async (blob) => {
        if (cancelled) return;
        if (kind === 'pdf' || kind === 'image') {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        } else if (kind === 'docx') {
          const mammoth = await import('mammoth');
          const result = await mammoth.extractRawText({ arrayBuffer: await blob.arrayBuffer() });
          if (!cancelled) setText(result.value || 'This document contains no readable text.');
        } else {
          const value = await blob.text();
          if (!cancelled) setText(value.slice(0, 200_000));
        }
      })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [downloadPath, kind]);

  if (loading) return <Loading label="Loading preview…" />;
  if (error) return <ErrorBox message={`Preview could not be loaded. ${error}`} />;
  if (kind === 'pdf' && url) return <iframe className="submission-preview-frame" src={url} title={`Preview of ${fileName}`} />;
  if (kind === 'image' && url) return <img className="submission-preview-image" src={url} alt={`Preview of ${fileName}`} />;
  if ((kind === 'text' || kind === 'docx') && text !== null) {
    return <pre className="submission-preview-text" aria-label={`Preview of ${fileName}`}>{text}</pre>;
  }
  return (
    <div className="inline-empty">
      <strong>Preview is not available for this file type.</strong>
      <span>Download the file to open it on your device.</span>
    </div>
  );
}
