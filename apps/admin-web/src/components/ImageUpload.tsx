import { useCallback, useRef, useState, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import Cropper from 'react-easy-crop';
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

type CropArea = { x: number; y: number; width: number; height: number };

async function getCroppedDataUrl(imageSrc: string, crop: CropArea): Promise<string> {
  const image = new Image();
  image.src = imageSrc;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not load image.'));
  });
  const canvas = document.createElement('canvas');
  canvas.width = crop.width;
  canvas.height = crop.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process image.');
  ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  return canvas.toDataURL('image/png');
}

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
  recommended,
  aspect = 1,
}: {
  label: string;
  hint?: string;
  value: string | null;
  onChange: (url: string | null) => void;
  path: string;
  accept?: string;
  previewSize?: number;
  className?: string;
  recommended?: string;
  aspect?: number;
}) {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<CropArea | null>(null);
  const allowed = accept.split(',').map((item) => item.trim());

  async function uploadDataUrl(dataUrl: string, ext: string) {
    setUploading(true);
    try {
      const result = await api.admin.uploadImage(`${path}.${ext}`, dataUrl);
      onChange(`${result.url}?v=${Date.now()}`);
      notify('Image uploaded. Save to apply it.');
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleFile(file: File) {
    const ext = IMAGE_TYPES[file.type];
    if (!ext || !allowed.includes(file.type)) {
      notify('Choose a GIF, PNG, JPEG or WebP image.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      notify('Keep the image under 4 MB.', 'error');
      return;
    }
    // GIFs keep their animation; skip cropping.
    if (file.type === 'image/gif') {
      const dataUrl = await readAsDataUrl(file);
      await uploadDataUrl(dataUrl, ext);
      return;
    }
    const dataUrl = await readAsDataUrl(file);
    setImageSrc(dataUrl);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setCropOpen(true);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await handleFile(file);
  }

  const onCropComplete = useCallback((_area: unknown, areaPixels: CropArea) => {
    setCroppedAreaPixels(areaPixels);
  }, []);

  async function saveCrop() {
    if (!imageSrc || !croppedAreaPixels) {
      notify('Adjust the crop area first.', 'error');
      return;
    }
    try {
      const dataUrl = await getCroppedDataUrl(imageSrc, croppedAreaPixels);
      setCropOpen(false);
      setImageSrc(null);
      await uploadDataUrl(dataUrl, 'png');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  }

  function cancelCrop() {
    setCropOpen(false);
    setImageSrc(null);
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
      {recommended && <span className="field-hint">Recommended: {recommended}</span>}
      {hint && <span className="field-hint">{hint}</span>}

      {cropOpen && imageSrc && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 1000,
            padding: 16,
          }}
        >
          <div style={{ background: 'var(--tc-surface, #fff)', borderRadius: 12, padding: 16, width: 'min(520px, 100%)', display: 'grid', gap: 12 }}>
            <span className="field-label">{label} — crop & zoom</span>
            <div style={{ position: 'relative', width: '100%', height: 320, background: '#111', borderRadius: 8, overflow: 'hidden' }}>
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            </div>
            <label className="field" style={{ gap: 4 }}>
              <span className="field-label">Zoom</span>
              <input type="range" min={1} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
            </label>
            <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
              <Button type="button" variant="ghost" onClick={cancelCrop}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void saveCrop()} loading={uploading}>
                Save crop
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
