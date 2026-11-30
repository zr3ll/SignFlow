import { useEffect, useRef, useState } from 'react';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { fmtDate } from '../lib/format';
import { Alert, Modal, PageHeader, Spinner, useToast } from '../components/ui';
import SignaturePad from '../components/SignaturePad';
import OtpInput from '../components/OtpInput';

export default function MySignature() {
  const { t } = useI18n();
  const { refresh } = useAuth();
  const toast = useToast();
  const pad = useRef(null);
  const [current, setCurrent] = useState(null);
  const [img, setImg] = useState('');
  const [empty, setEmpty] = useState(true);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [otpOpen, setOtpOpen] = useState(false);
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await api.get('/signatures');
    setCurrent(data.signature);
    if (data.signature) {
      const res = await api.get('/signatures/image', { responseType: 'blob' });
      setImg(URL.createObjectURL(res.data));
    }
  };
  useEffect(() => { load(); }, []);

  const start = async () => {
    setError('');
    if (empty && !file) return setError(t('drawSignature'));
    try {
      const { data } = await api.post('/signatures/otp');
      setDevOtp(data.devOtp || ''); setCode(''); setOtpOpen(true);
    } catch (e) { setError(errorMessage(e)); }
  };
  const save = async () => {
    setBusy(true); setError('');
    try {
      const fd = new FormData();
      fd.append('code', code);
      if (file) fd.append('file', file); else fd.append('dataUrl', pad.current.toDataURL());
      await api.post('/signatures', fd);
      toast(t('signatureSaved'));
      setOtpOpen(false); setFile(null); setPreview(''); pad.current?.clear();
      await load(); await refresh();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title={t('mySignature')} subtitle={t('signatureNote')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad space-y-4">
          <h2>{t('drawSignature')}</h2>
          {error && !otpOpen && <Alert tone="error">{error}</Alert>}
          {preview ? <img src={preview} alt="" className="h-44 w-full rounded-xl border border-slate-200 object-contain" /> : <SignaturePad ref={pad} onChange={setEmpty} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="btn-ghost btn-sm" onClick={() => { pad.current?.clear(); setFile(null); setPreview(''); }}>{t('clear')}</button>
            <label className="btn-secondary btn-sm cursor-pointer">{t('uploadSignature')}
              <input type="file" accept="image/png" className="hidden" onChange={(e) => { const f = e.target.files[0]; if (f) { setFile(f); setPreview(URL.createObjectURL(f)); } }} />
            </label>
          </div>
          <button className="btn-primary w-full" onClick={start}>{t('saveSignature')}</button>
        </div>
        <div className="card card-pad">
          <h2 className="mb-3">{t('currentSignature')}</h2>
          {current ? (
            <>
              <div className="flex h-44 items-center justify-center rounded-xl border border-slate-200 bg-[repeating-linear-gradient(45deg,#f8fafc,#f8fafc_10px,#fff_10px,#fff_20px)]">
                {img && <img src={img} alt="Signature" className="max-h-36 max-w-full" />}
              </div>
              <p className="help mt-2">{fmtDate(current.uploaded_at)}</p>
            </>
          ) : <Alert tone="warning">{t('noSignature')}</Alert>}
        </div>
      </div>
      <Modal open={otpOpen} onClose={() => setOtpOpen(false)} title={t('otpTitle')}
        footer={<><button className="btn-secondary" onClick={() => setOtpOpen(false)}>{t('cancel')}</button><button className="btn-primary" disabled={busy || code.length !== 6} onClick={save}>{busy && <Spinner />}{t('save')}</button></>}>
        <div className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          {devOtp && <Alert tone="info">{t('devCode', { code: devOtp })}</Alert>}
          <OtpInput value={code} onChange={setCode} autoFocus />
        </div>
      </Modal>
    </>
  );
}
