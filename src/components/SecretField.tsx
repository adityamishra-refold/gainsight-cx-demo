'use client';

import { useState } from 'react';

export function SecretField({ value }: { value: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="flex-1 truncate rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-xs">{shown ? value : `${value.slice(0, 10)}${'•'.repeat(24)}`}</code>
      <button onClick={() => setShown((s) => !s)} className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium hover:bg-canvas">
        {shown ? 'Hide' : 'Reveal'}
      </button>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium hover:bg-canvas"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
