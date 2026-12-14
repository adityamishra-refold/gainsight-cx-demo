'use client';

/** Small X button that stops waiting for a connection and closes the portal tab. */
export function StopButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Stop waiting and close the portal"
      aria-label="Stop waiting and close the portal"
      className="grid h-8 w-8 place-items-center rounded-full border border-line bg-white text-muted hover:border-bad hover:text-bad"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}
