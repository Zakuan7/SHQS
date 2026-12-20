'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface DoorQrScannerProps {
  onValidScan: () => void;
  openLabel: string;
  stopLabel: string;
  invalidQrMsg: string;
  cameraDeniedMsg: string;
}

export default function DoorQrScanner({
  onValidScan,
  openLabel,
  stopLabel,
  invalidQrMsg,
  cameraDeniedMsg,
}: DoorQrScannerProps) {
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const validateDecodedText = (decodedText: string): boolean => {
    try {
      const url = new URL(decodedText);
      const dept = url.searchParams.get('dept');
      const gate = Number(url.searchParams.get('gate'));
      const currentBucket = Math.floor(Date.now() / 1000 / 300);
      return dept === 'CLN' && !Number.isNaN(gate) && Math.abs(currentBucket - gate) <= 1;
    } catch {
      return false;
    }
  };

  const stopScanner = async () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      await scannerRef.current.stop();
      scannerRef.current.clear();
    }
    setScanning(false);
  };

  const startScanner = async () => {
    setScanError(null);
    setScanning(true);

    setTimeout(async () => {
      try {
        const html5Qr = new Html5Qrcode('door-qr-reader');
        scannerRef.current = html5Qr;

        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (validateDecodedText(decodedText)) {
              await stopScanner();
              onValidScan();
            } else {
              setScanError(invalidQrMsg);
            }
          },
          () => {}
        );
      } catch {
        setScanning(false);
        setScanError(cameraDeniedMsg);
      }
    }, 100);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div className="space-y-3">
      {!scanning ? (
        <button
          type="button"
          onClick={startScanner}
          className="w-full bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-3.5 rounded-xl text-base shadow transition"
        >
          {openLabel}
        </button>
      ) : (
        <div className="space-y-3">
          <div
            id="door-qr-reader"
            className="w-full overflow-hidden rounded-xl border-2 border-teal-600 bg-black"
          />
          <button
            type="button"
            onClick={stopScanner}
            className="w-full bg-slate-700 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-sm"
          >
            {stopLabel}
          </button>
        </div>
      )}

      {scanError && (
        <p role="alert" className="text-sm font-semibold text-red-700 bg-red-50 p-3 rounded-xl">
          {scanError}
        </p>
      )}
    </div>
  );
}
