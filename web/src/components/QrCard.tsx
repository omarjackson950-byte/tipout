import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

export function QrCard({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!canvas.current) return;
    void QRCode.toCanvas(canvas.current, url, {
      width: 208,
      margin: 1,
      color: { dark: "#1c1612", light: "#f6f1e7" },
    });
  }, [url]);

  return (
    <section className="qr sheet">
      <h2>Customer tip</h2>
      <p>Anyone with testnet USDC can add to this pool before it is paid out. The QR opens the tip page.</p>
      <canvas ref={canvas} aria-label="QR code for the tip page" />
      <p className="url">{url}</p>
      <button
        type="button"
        className="button ghost"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => {
            setCopied(true);
          });
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </section>
  );
}
