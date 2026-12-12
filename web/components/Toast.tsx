"use client";

import { useEffect } from "react";

export function Toast({ text, onDone, action }: {
  text: string;
  onDone: () => void;
  action?: { label: string; onClick: () => void };
}) {
  useEffect(() => {
    const id = setTimeout(onDone, action ? 6000 : 2600);
    return () => clearTimeout(id);
  }, [text, onDone, action]);
  return (
    <div className={action ? "toast toast-action" : "toast"} role="status">
      {text}
      {action && <button onClick={() => { action.onClick(); onDone(); }}>{action.label}</button>}
    </div>
  );
}
