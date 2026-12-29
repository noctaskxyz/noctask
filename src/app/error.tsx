"use client";
export default function Failed({ reset }: { error: Error; reset: () => void }) {
  return <section className="desk"><div className="card gate"><h2>This page stumbled</h2><p>Nothing on your desk was changed by that. Try once more.</p><button type="button" className="btn btn-lime" onClick={reset}>Try again</button></div></section>;
}
