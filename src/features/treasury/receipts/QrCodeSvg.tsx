import { useMemo } from "react";
import QRCode from "qrcode";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  margin?: number;
  className?: string;
  ariaLabel?: string;
}

/**
 * Synchronous, zero-dependency-on-network SVG QR code renderer using `qrcode`.
 * Renders a single crisp <path> on a white background for screen and print.
 */
export function QrCodeSvg({
  value,
  size = 160,
  margin = 2,
  className = "",
  ariaLabel,
}: QrCodeSvgProps) {
  const { viewBoxSize, pathData } = useMemo(() => {
    if (!value) {
      return { viewBoxSize: 21, pathData: "" };
    }
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const moduleCount = qr.modules.size;
    const data = qr.modules.data;
    const total = moduleCount + margin * 2;
    let d = "";

    for (let y = 0; y < moduleCount; y++) {
      for (let x = 0; x < moduleCount; x++) {
        if (data[y * moduleCount + x]) {
          d += `M${x + margin},${y + margin}h1v1h-1z`;
        }
      }
    }

    return { viewBoxSize: total, pathData: d };
  }, [value, margin]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={ariaLabel ?? `QR Code for ${value}`}
      className={`bg-white block ${className}`}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
      {pathData && <path d={pathData} fill="#000000" />}
    </svg>
  );
}
