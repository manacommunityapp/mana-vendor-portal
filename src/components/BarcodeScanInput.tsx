import { useEffect, useRef, useState } from 'react';
import { Button, Input } from '@manacommunityapp/ui-kit';

type DetectedBarcode = { rawValue?: string };
type BarcodeDetectorLike = { detect(source: ImageBitmapSource): Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

export function BarcodeScanInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  onScan,
  disabled,
  autoFocus,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange(value: string): void;
  onScan(code: string, mode: 'CAMERA' | 'KEYBOARD_WEDGE'): void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!cameraOpen) return;
    let active = true;
    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!ctor || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera barcode detection is not supported in this browser. Use a USB 2D scanner (keyboard wedge) or enter the code manually.',
      );
      setCameraOpen(false);
      return;
    }

    setCameraError('');
    const detector = new ctor({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'data_matrix'] });

    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const loop = async () => {
          if (!active || !videoRef.current) return;
          try {
            const hits = await detector.detect(videoRef.current);
            const raw = hits[0]?.rawValue?.trim();
            if (raw) {
              setCameraOpen(false);
              onChange(raw);
              onScan(raw, 'CAMERA');
              return;
            }
          } catch {
            // Keep scanning frames while video warms up.
          }
          rafRef.current = window.requestAnimationFrame(() => void loop());
        };
        rafRef.current = window.requestAnimationFrame(() => void loop());
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Camera unavailable (${err.message}). Use a USB scanner or manual entry.`
            : 'Camera permission denied. Use a USB scanner or manual entry.',
        );
        setCameraOpen(false);
      }
    })();

    return () => {
      active = false;
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOpen, onChange, onScan]);

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-[var(--foreground)]">
        {label}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          className="min-h-[44px] flex-1 font-mono"
          placeholder={placeholder}
          value={value}
          autoFocus={autoFocus}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && value.trim()) {
              e.preventDefault();
              onScan(value.trim(), 'KEYBOARD_WEDGE');
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px]"
          disabled={disabled}
          onClick={() => {
            setCameraError('');
            setCameraOpen((open) => !open);
          }}
        >
          {cameraOpen ? 'Stop camera' : 'Scan camera'}
        </Button>
      </div>
      {cameraError ? (
        <p role="alert" className="text-xs text-amber-800">
          {cameraError}
        </p>
      ) : null}
      {cameraOpen ? (
        <div className="overflow-hidden rounded-lg border-2 border-[var(--primary)] bg-black">
          <video ref={videoRef} playsInline muted className="h-56 w-full object-cover" />
          <p className="bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--muted-foreground)]">
            Point the camera at the AWB barcode or package QR. Press Enter in the field for USB/Bluetooth 2D scanners.
          </p>
        </div>
      ) : null}
    </div>
  );
}
