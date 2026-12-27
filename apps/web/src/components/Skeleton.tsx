export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = 'h-5 w-full' }: SkeletonProps) {
  return <div aria-hidden="true" className={`bg-ground rounded-control ${className}`.trim()} />;
}
