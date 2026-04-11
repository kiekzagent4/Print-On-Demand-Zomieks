import { useEffect, useRef, useState, useCallback } from "react";

interface QrScannerProps {
  onScan: (value: string) => void;
  onClose: () => void;
}

export function QrScanner({ onScan, onClose }: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const scanningRef = useRef(true);

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let animFrame: number;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 480 } },
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Check if BarcodeDetector is available (Chrome, Edge, Android)
        const hasBarcodeDetector = "BarcodeDetector" in window;
        let detector: { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } | null = null;
        if (hasBarcodeDetector) {
          detector = new (window as unknown as { BarcodeDetector: new (opts: { formats: string[] }) => typeof detector }).BarcodeDetector({ formats: ["qr_code"] });
        }

        const scan = async () => {
          if (!scanningRef.current || !videoRef.current) return;

          if (detector) {
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (barcodes.length > 0) {
                const value = barcodes[0].rawValue;
                if (value) { stopCamera(); onScan(value); return; }
              }
            } catch { /* detection failed, retry */ }
          }

          animFrame = requestAnimationFrame(scan);
        };

        scan();
      } catch (err) {
        setError("Camera access denied. Please allow camera access to scan QR codes.");
        console.error("[QrScanner] Camera error:", err);
      }
    })();

    return () => {
      cancelAnimationFrame(animFrame);
      stopCamera();
    };
  }, [onScan, stopCamera]);

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 10000,
      background: "rgba(0,0,0,0.9)", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
    }}>
      <div style={{ position: "relative", maxWidth: 400, width: "90%" }}>
        <button
          onClick={() => { stopCamera(); onClose(); }}
          style={{
            position: "absolute", top: -40, right: 0, background: "none",
            border: "none", color: "white", fontSize: "1.5rem", cursor: "pointer",
          }}
        >
          &times;
        </button>

        {error ? (
          <div style={{ color: "#fca5a5", textAlign: "center", padding: "2rem", fontSize: "0.9rem" }}>{error}</div>
        ) : (
          <>
            <video
              ref={videoRef}
              style={{ width: "100%", borderRadius: 16, background: "#000" }}
              playsInline
              muted
            />
            <canvas ref={canvasRef} style={{ display: "none" }} />
            {/* Scan overlay */}
            <div style={{
              position: "absolute", inset: "20%",
              border: "2px solid rgba(124,58,237,0.6)",
              borderRadius: 12, pointerEvents: "none",
            }} />
            <p style={{ color: "#94a3b8", textAlign: "center", marginTop: 12, fontSize: "0.85rem" }}>
              Point camera at QR code on packing slip
            </p>
          </>
        )}
      </div>
    </div>
  );
}
