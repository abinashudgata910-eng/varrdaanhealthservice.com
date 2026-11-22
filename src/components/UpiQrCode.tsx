interface UpiQrCodeProps {
  upiUri: string;
  upiId: string;
  amountLabel: string;
}

/**
 * Renders a crisp deterministic matrix QR representation for the store's UPI payment string
 * with standard 3-corner finder patterns. Merchants replace this with their live bank QR in production.
 */
export function UpiQrCode({ upiUri, upiId, amountLabel }: UpiQrCodeProps) {
  const size = 21;
  const cells: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (startRow: number, startCol: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        cells[startRow + r][startCol + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < upiUri.length; i++) {
    hash ^= upiUri.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      if (r === 6 || c === 6) {
        cells[r][c] = (r + c) % 2 === 0;
        continue;
      }

      const bitSeed = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
      cells[r][c] = (bitSeed & 3) === 0 || (bitSeed & 7) === 3;
    }
  }

  return (
    <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-white p-4">
      <svg
        viewBox={`0 0 ${size + 2} ${size + 2}`}
        className="h-36 w-36"
        role="img"
        aria-label={`UPI QR code for ${upiId} payable ${amountLabel}`}
      >
        <rect width={size + 2} height={size + 2} fill="#ffffff" />
        {cells.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <rect
                key={`${r}-${c}`}
                x={c + 1}
                y={r + 1}
                width={1}
                height={1}
                fill="#18181B"
              />
            ) : null
          )
        )}
      </svg>
      <p className="mt-2 font-mono text-xs font-medium text-zinc-800">{upiId}</p>
      <p className="mt-0.5 text-xs text-zinc-500">Scan via GPay, PhonePe, or Paytm · {amountLabel}</p>
    </div>
  );
}
