import { PLAN } from "@/config/plan";
import { Dots } from "@/components/site/Dots";
import { meta, Title } from "@/components/site/Page";
import { State } from "@/components/site/Parts";

export const metadata = meta("/plan", "Stages", "What NOCTASK does today and what is planned, without dates.");
const NAMES = { 1: ["First stage", "On this site now"], 2: ["Second stage", "Planned"], 3: ["Third stage", "Planned, after the second holds up"] } as const;
export default function Page() {
  return (
    <>
      <Title icon="flag" tone="orange" title="Stages">What can be used today, and what is only an intention.</Title>
      <div className="plain">
        <div className="two">
          <div className="card" data-stage="" style={{ minHeight: 520 }}><Dots scene="builders" className="fill" /></div>
          <div style={{ display: "grid", gap: "var(--grid)" }}>
            {([1, 2, 3] as const).map((s) => (
              <section key={s} className="card panel">
                <h2>{NAMES[s][0]}<small>{NAMES[s][1]}</small></h2>
                {PLAN.filter((p) => p.stage === s).map((p) => <div key={p.name} className="row"><div><b style={{ fontWeight: 500 }}>{p.name}</b><p className="micro">{p.about}</p></div><State now={p.now} /></div>)}
              </section>
            ))}
          </div>
        </div>
        <p className="quiet">There are no dates here, because a date would be a guess. Trading for you, or holding your funds, is not on the list at all.</p>
      </div>
    </>
  );
}
