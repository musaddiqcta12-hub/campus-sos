import { useEffect, useState } from 'react';

export function secondsUntil(deadline?: string | null): number {
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000));
}

export function useCountdown(deadline?: string | null): number {
  const [remaining, setRemaining] = useState(() => secondsUntil(deadline));

  useEffect(() => {
    setRemaining(secondsUntil(deadline));
    if (!deadline) return;
    const timer = setInterval(() => {
      setRemaining(secondsUntil(deadline));
    }, 250);
    return () => clearInterval(timer);
  }, [deadline]);

  return remaining;
}
