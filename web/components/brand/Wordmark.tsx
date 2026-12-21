export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display italic text-ink ${className}`}>
      twiggy<span className="text-chili">.</span>
    </span>
  );
}
