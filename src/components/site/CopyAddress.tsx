"use client";
import { useState } from "react";
export function CopyAddress({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn btn-dark btn-small" onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); }, () => undefined)}>{done ? "Copied" : "Copy"}</button>;
}
