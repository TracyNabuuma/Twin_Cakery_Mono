import { useRef, useState, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { errorMessage } from '@/lib/hooks';
import { Button } from '@/components/ui';
import { useToast } from '@/components/Toast';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  'image/gif': 'gif',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

export const ALL_IMAGE_ACCEPT = 'image/gif,image/png,image/jpeg,image/webp';

/**
 * Image picker that uploads to the shared twin-cakery-images Supabase bucket and
 * returns the public bucket URL. No external image URLs are accepted.
 *
 * `path` is the bucket path without an extension, for example `products/p-red-velvet`.
 */
export function ImageUploadField({
  label,
  hint,
  value,
  onChange,
  path,
  accept = ALL_IMAGE_ACCEPT,
  previewSize = 96,
  className = 'span-2',
}: {
  label: string;
  hint?: string;
  value: string | null;
  onChange: (url: string | null) => void;
  path: string;
  accept?: string;
  previewSize?: number;
  className?: string;
}) {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const allowed = accept.split(',').map((item) => item.trim());

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const ext = IMAGE_TYPES[file.type];
    if (!ext || !allowed.includes(file.type)) {
      notify('Choose a GIF, PNG, JPEG or WebP image.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      notify('Keep the image under 4 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await readAsDataUrl(file);
      const result = await api.admin.uploadImage(`${path}.${ext}`, dataUrl);
      onChange(`${result.url}?v=${Date.now()}`);
      notify('Image uploaded. Save to apply it.');
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className={`field ${className}`.trim()}>
      <span className="field-label">{label}</span>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        {value ? (
          <img
            src={value}
            alt={`${label} preview`}
            style={{ width: previewSize, height: previewSize, objectFit: 'cover', borderRadius: 10, background: 'var(--surface-2, #f7efe0)' }}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{
              width: previewSize,
              height: previewSize,
              borderRadius: 10,
              border: '1px dashed var(--tc-border)',
              background: 'var(--tc-bg)',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--tc-text-muted)',
              fontSize: 11,
              textAlign: 'center',
            }}
          >
            No image
          </div>
        )}
        <input ref={fileRef} type="file" accept={accept} style={{ display: 'none' }} onChange={(e) => void upload(e)} />
        <Button type="button" size="sm" variant="outline" loading={uploading} onClick={() => fileRef.current?.click()}>
          <Upload size={14} /> {value ? 'Replace image' : 'Upload image'}
        </Button>
        {value ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            Remove
          </Button>
        ) : null}
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}
