import { useEffect, useState } from 'react';
import { imageService } from '@/services/index.js';
import { encodeImage } from '@/utils/image.js';

/** A stored picture (event / bulletin). With `zoom`, clicking it opens it full size. */
export default function StoredImage({ id, alt, className = '', zoom = false }) {
  const [src, setSrc] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    imageService.url(id).then((u) => live && setSrc(u)).catch(() => {});
    return () => { live = false; };
  }, [id]);
  if (!src) return <span className={`stored-img loading ${className}`} aria-hidden="true" />;
  const img = <img src={src} alt={alt} className={`stored-img ${className}`} loading="lazy" />;
  if (!zoom) return img;
  return (
    <>
      <button type="button" className="stored-img-btn" onClick={() => setOpen(true)} aria-label={`Open picture: ${alt}`}>{img}</button>
      {open && <FullPageImage src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * A picture over the whole page. It first fits the screen; "Actual size" (or clicking the picture) shows it at full
 * width to read the small print, scrolling down. Esc or × closes it.
 */
function FullPageImage({ src, alt, onClose }) {
  const [actual, setActual] = useState(false);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  return (
    <div className="image-viewer" role="dialog" aria-modal="true" aria-label={alt} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <header className="image-viewer-bar">
        <strong>{alt}</strong>
        <div className="row">
          <button type="button" className="btn ghost small" onClick={() => setActual((a) => !a)}>{actual ? 'Fit to screen' : 'Actual size'}</button>
          <a className="btn ghost small" href={src} download={`${alt || 'picture'}`}>Download</a>
          <button type="button" className="image-viewer-close" onClick={onClose} aria-label="Close" autoFocus>×</button>
        </div>
      </header>
      <div className={`image-viewer-stage${actual ? ' actual' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <img src={src} alt={alt} onClick={() => setActual((a) => !a)} />
      </div>
    </div>
  );
}

/** The picture field of a form: choose, preview, remove. value: { id } kept / { base64, preview } new / null none. */
export function ImageField({ label = 'Picture (optional)', value, onChange, disabled, maxSide = 1600, encode = encodeImage }) {
  const [error, setError] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const base64 = await encode(file, maxSide);
      onChange({ base64, preview: `data:image/jpeg;base64,${base64}` });
    } catch (x) { setError(x.message || 'Could not read this image.'); }
  };
  return (
    <div className="image-field">
      <span className="image-field-label">{label}</span>
      {value ? (
        <div className="image-field-preview">
          {value.preview ? <img src={value.preview} alt="Chosen picture" className="stored-img" /> : <StoredImage id={value.id} alt="Current picture" />}
          <div className="row">
            <label className="btn ghost small">Change<input type="file" accept="image/*" hidden disabled={disabled} onChange={pick} /></label>
            <button type="button" className="btn ghost small" disabled={disabled} onClick={() => onChange(null)}>Remove picture</button>
          </div>
        </div>
      ) : (
        <label className="image-field-drop">
          <span aria-hidden="true">🖼️</span> Upload a picture (JPG or PNG)
          <input type="file" accept="image/*" disabled={disabled} onChange={pick} aria-label={label} />
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

/** What a form sends for its picture field, given the value it started with. */
export function imagePayload(initialId, value) {
  if (value?.base64) return { image: value.base64 };
  if (!value && initialId) return { removeImage: true };
  return {};
}
