"use client";

import { useEffect } from "react";

export function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const id = setTimeout(onDone, 2600);
    return () => clearTimeout(id);
  }, [text, onDone]);
  return <div className="toast" role="status">{text}</div>;
}
