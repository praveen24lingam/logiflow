import { encodeCode39 } from '../lib/code39';

export function Barcode({ value, className = '' }: { value: string; className?: string }) {
  const { totalWidth, bars } = encodeCode39(value);

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 40`}
      preserveAspectRatio="none"
      fill="currentColor"
      aria-hidden="true"
      className={`block ${className}`.trim()}
    >
      {bars.map((bar, index) => (
        <rect key={`${bar.x}-${index}`} x={bar.x} y={0} width={bar.width} height={40} />
      ))}
    </svg>
  );
}
