import { useEffect, useRef, useState } from 'react';
import { profilePhotoService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { encodeImage } from '@/utils/image.js';
import { barcodeSvg } from '@/utils/barcode.js';
import { LOGO, TAGLINE, idCardData } from './idCardPrint.js';

export { downloadIdCardPdf } from './idCardPrint.js';

/**
 * The employee ID card (My Profile). Upright like a real card on a phone; horizontal when there is room (laptop).
 * Full admins can change the photo from here.
 */
export default function IdCard({ person, onPhoto }) {
  const { isFullAdmin } = useAuth();
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const data = idCardData(person);

  useEffect(() => {
    let live = true;
    profilePhotoService.get().then((url) => { if (live) { setPhoto(url); onPhoto?.(url); } }).catch(() => {});
    return () => { live = false; };
  }, []);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      await profilePhotoService.save(await encodeImage(file));
      const url = await profilePhotoService.get();
      setPhoto(url); onPhoto?.(url);
    } catch (e) { setError(e.message || 'Could not upload this image.'); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ''; }
  };

  return (
    <div className="idcard-wrap">
      <article className="idcard" aria-label={`ID card of ${data.name}`}>
        <span className="idcard-slot" aria-hidden="true" />
        <header className="idcard-head">
          <img src={LOGO} alt="Decent Decor Pvt. Ltd." className="idcard-logo" />
          <span className="idcard-tag">Employee ID card</span>
        </header>
        <svg className="idcard-wave" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 26 C120 2 250 44 400 8 L400 40 L0 40Z" fill="#3AA84A" />
          <path d="M0 34 C140 14 260 46 400 20 L400 40 L0 40Z" fill="#0A74A3" />
        </svg>
        <div className="idcard-body">
          <div className="idcard-photo">
            {photo ? <img src={photo} alt={`Photo of ${data.name}`} /> : <span aria-hidden="true">{data.name.charAt(0).toUpperCase()}</span>}
          </div>
          <div className="idcard-info">
            <h2 className="idcard-name">{data.name}</h2>
            <p className="idcard-role">{data.designation}</p>
            <dl className="idcard-rows">
              {data.rows.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <div className="idcard-barcode" dangerouslySetInnerHTML={{ __html: barcodeSvg(data.code, { height: 44 }) }} />
          </div>
        </div>
        <footer className="idcard-foot">{TAGLINE}</footer>
      </article>
      {isFullAdmin && (
        <p className="idcard-photo-actions">
          <button type="button" className="link-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? 'Uploading…' : photo ? 'Change photo' : 'Add photo'}
          </button>
          <input ref={inputRef} className="sr-only" type="file" accept="image/*" aria-label="Choose profile photo"
            onChange={(e) => upload(e.target.files?.[0])} />
        </p>
      )}
      {error && <p className="error small" role="alert">{error}</p>}
    </div>
  );
}
