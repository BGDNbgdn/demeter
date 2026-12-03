import { useCallback, useEffect, useRef, useState } from 'react';
import { Notice } from '../../components/ui/misc';
import { bestCamera, backCameras, lensName, zoomSteps, type Cam, type ZoomRange } from '../../lib/camera';

/** Seen the same code again within this window while scanning continuously → ignore it. */
const SAME_CODE_COOLDOWN_MS = 3500;
/** Pause between looks at the picture. */
const SCAN_EVERY_MS = 90;
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
const PREF_KEY = 'demeter-camera';

interface Pref { lens?: string; zoom?: number }
const readPref = (): Pref => { try { return JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Pref; } catch { return {}; } };
const savePref = (p: Pref) => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...readPref(), ...p })); } catch { /* only a convenience */ } };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** ZXing is loaded only when a scanner is opened, so it never slows normal use. */
async function makeReader() {
  const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const hints = new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  return new BrowserMultiFormatOneDReader(hints as Any);
}

function decodeCanvas(reader: Awaited<ReturnType<typeof makeReader>>, canvas: HTMLCanvasElement): string | null {
  try { return reader.decodeFromCanvas(canvas).getText(); } catch { return null; }
}

interface Props {
  /**
   * Called with each detected code. In `continuous` mode the scanner waits for the returned promise,
   * then keeps looking (so you can scan a whole shopping bag without reopening the camera).
   */
  onDetect: (code: string) => void | Promise<void>;
  continuous?: boolean;
  /** Hint under the video. */
  hint?: string;
  /** Shorter video (leaves room for a result list underneath). */
  wide?: boolean;
}

/**
 * Camera barcode scanner: picks the lens that can do close-ups, zooms to 2×, looks at the middle of the picture
 * about ten times a second. If a barcode still won't read, "Take a photo" uses the iPhone's own camera
 * (full focus and macro) and reads the barcode from the picture.
 */
export function BarcodeScanner({ onDetect, continuous = false, hint, wide = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cams, setCams] = useState<Cam[]>([]);
  const [camId, setCamId] = useState<string | null>(null);
  const [lens, setLens] = useState('');
  const [range, setRange] = useState<ZoomRange | null>(null);
  const [zoomIdx, setZoomIdx] = useState<number>(() => readPref().zoom ?? 1);
  const [torch, setTorch] = useState<boolean | null>(null); // null = not available
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  // the camera must not restart just because the parent re-rendered with a new callback
  const cb = useRef(onDetect);
  cb.current = onDetect;

  const busy = useRef(false);
  const last = useRef({ code: '', at: 0 });
  const done = useRef(false);
  const handle = useCallback(async (code: string) => {
    const now = Date.now();
    if (busy.current || done.current) return;
    if (continuous && code === last.current.code && now - last.current.at < SAME_CODE_COOLDOWN_MS) return;
    busy.current = true;
    last.current = { code, at: now };
    if (!continuous) done.current = true;
    try { await cb.current(code); } finally { busy.current = false; last.current.at = Date.now(); }
  }, [continuous]);

  const steps = zoomSteps(range);
  const zoom = steps[Math.min(zoomIdx, steps.length - 1)];
  /** Without a real zoom control the picture is enlarged in software (and only that part is read). */
  const softZoom = range ? 1 : zoom;
  const softZoomRef = useRef(softZoom);
  softZoomRef.current = softZoom;

  // ---- camera + reading loop
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    done.current = false;

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera is not available in this browser.');
        const video = videoRef.current!;
        const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
        stream = await navigator.mediaDevices.getUserMedia({ video: camId ? { deviceId: { exact: camId }, ...size } : { facingMode: { ideal: 'environment' }, ...size }, audio: false });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;

        // camera names are only readable after permission was granted
        const all = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput').map(d => ({ deviceId: d.deviceId, label: d.label }));
        const back = backCameras(all.filter(d => d.label));
        setCams(back);
        if (!camId) {
          const best = bestCamera(back, readPref().lens);
          if (best && best.label !== track.label && best.deviceId) { stream.getTracks().forEach(t => t.stop()); setCamId(best.deviceId); return; }
        }
        setLens(track.label);

        video.srcObject = stream;
        await video.play();

        const caps = (track.getCapabilities?.() ?? {}) as Any;
        if (caps.focusMode?.includes?.('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as Any] }).catch(() => {});
        setRange(caps.zoom && caps.zoom.max > caps.zoom.min ? { min: caps.zoom.min, max: caps.zoom.max } : null);
        setTorch(caps.torch ? false : null);

        const Detector = (window as Any).BarcodeDetector;
        const detector = Detector ? new Detector({ formats: FORMATS }) : null;
        const reader = detector ? null : await makeReader();
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const look = async () => {
          if (stopped || done.current) return;
          try {
            if (!busy.current && video.readyState >= 2 && video.videoWidth) {
              if (detector) {
                const found = await detector.detect(video);
                if (found[0]?.rawValue) await handle(found[0].rawValue);
              } else if (reader && ctx) {
                // read the middle of the picture, where the guide box is
                const vw = video.videoWidth; const vh = video.videoHeight; const z = softZoomRef.current;
                const cw = (vw * 0.9) / z; const ch = (vh * (vh > vw ? 0.4 : 0.65)) / z;
                canvas.width = Math.round(Math.min(cw, 1280)); canvas.height = Math.round(ch * (canvas.width / cw));
                ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
                const code = decodeCanvas(reader, canvas);
                if (code) await handle(code);
              }
            }
          } catch { /* keep looking */ }
          if (!stopped && !done.current) timer = setTimeout(() => void look(), SCAN_EVERY_MS);
        };
        void look();
      } catch (e) {
        const err = e as Error;
        const msg = `${err.name} ${err.message}`;
        setError(/denied|permission|notallowed/i.test(msg) ? 'Camera permission was denied. Allow it in Settings → Safari, take a photo, or type the barcode number.' : err.message || 'Could not start the camera.');
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      trackRef.current = null;
      stream?.getTracks().forEach(t => t.stop());
      const v = videoRef.current;
      if (v?.srcObject) { (v.srcObject as MediaStream).getTracks().forEach(t => t.stop()); v.srcObject = null; }
    };
  }, [camId, round, handle]);

  // ---- apply zoom
  useEffect(() => {
    if (range && trackRef.current) void trackRef.current.applyConstraints({ advanced: [{ zoom } as Any] }).catch(() => {});
  }, [zoom, range]);

  const chooseZoom = (i: number) => { setZoomIdx(i); savePref({ zoom: i }); };
  const nextLens = () => {
    if (cams.length < 2) return;
    const i = cams.findIndex(c => c.label === lens);
    const next = cams[(i + 1) % cams.length];
    savePref({ lens: next.label });
    setError(null);
    setCamId(next.deviceId);
  };
  const toggleTorch = () => {
    const on = !torch;
    void trackRef.current?.applyConstraints({ advanced: [{ torch: on } as Any] }).then(() => setTorch(on)).catch(() => setTorch(null));
  };

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoNote('Reading the photo…');
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const Detector = (window as Any).BarcodeDetector;
      let code: string | null = null;
      if (Detector) code = (await new Detector({ formats: FORMATS }).detect(bitmap))[0]?.rawValue ?? null;
      if (!code) {
        const reader = await makeReader();
        // whole photo first, then closer looks at the middle
        for (const part of [1, 0.6, 0.35]) {
          const cw = bitmap.width * part; const ch = bitmap.height * part;
          const scale = Math.min(1, 1600 / Math.max(cw, ch));
          canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
          ctx.drawImage(bitmap, (bitmap.width - cw) / 2, (bitmap.height - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
          code = decodeCanvas(reader, canvas);
          if (code) break;
        }
      }
      if (code) { setPhotoNote(null); done.current = false; last.current = { code: '', at: 0 }; await handle(code); }
      else setPhotoNote('No barcode found in that photo. Fill more of the picture with the barcode and try again.');
    } catch {
      setPhotoNote('Could not read that photo.');
    } finally {
      // iPhone pauses the live camera while the camera app is open — start it again
      if (continuous) setRound(r => r + 1);
    }
  };

  const pill = 'h-9 min-w-9 px-3 rounded-full text-[13px] font-bold backdrop-blur-md select-none';
  return (
    <div className="space-y-2" data-no-swipe>
      <div className={`relative ${wide ? 'aspect-[16/11]' : 'aspect-[4/3]'} rounded-3xl overflow-hidden bg-black`}>
        <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" style={{ transform: softZoom > 1 ? `scale(${softZoom})` : undefined }} />
        {!error && (
          <>
            <div className="pointer-events-none absolute left-[9%] right-[9%] top-[28%] bottom-[28%] rounded-2xl border-2 border-white/80" />
            <div className="pointer-events-none absolute left-[12%] right-[12%] top-1/2 h-0.5 -translate-y-1/2 bg-[#7ee8d6] shadow-[0_0_12px_#7ee8d6]" />
            <div className="absolute top-2 inset-x-2 flex justify-between">
              {cams.length > 1 ? <button type="button" onClick={nextLens} className={`${pill} bg-black/55 text-white`} aria-label={`Switch camera lens, now ${lensName(lens)}`}>↻ {lensName(lens)}</button> : <span />}
              {torch !== null && <button type="button" onClick={toggleTorch} aria-pressed={torch} className={`${pill} ${torch ? 'bg-white text-black' : 'bg-black/55 text-white'}`}>Light</button>}
            </div>
            <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5" role="group" aria-label="Zoom">
              {steps.map((_, i) => (
                <button key={i} type="button" onClick={() => chooseZoom(i)} aria-pressed={i === Math.min(zoomIdx, steps.length - 1)}
                  className={`${pill} ${i === Math.min(zoomIdx, steps.length - 1) ? 'bg-white text-black' : 'bg-black/55 text-white'}`}>{i + 1}×</button>
              ))}
            </div>
          </>
        )}
      </div>
      {error ? <Notice tone="warn">{error}</Notice> : <p className="text-[13px] text-muted text-center">{hint ?? 'Hold the pack about a hand’s length away and use 2× / 3× instead of moving closer.'}</p>}
      <label className="flex items-center justify-center h-11 rounded-full glass-btn text-[14px] font-semibold active:opacity-70">
        Won’t scan? Take a photo of the barcode
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => { void fromPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {photoNote && <p className="text-[13px] text-center text-warn" role="status">{photoNote}</p>}
    </div>
  );
}
