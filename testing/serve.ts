import http from "node:http";
import { memoryStore } from "@/lib/server/store";
import { Provider, type Mood } from "@t/provider";
import { oneNight } from "@t/world";

/*
 * Everything a whole site under test talks to, on this computer: the made-up chain on 7841, the model stand-in on 7843 and a store that speaks the
 * REST form of Redis on 7844. GET 7844/_ shows what is stored; POST 7844/_ changes the mood of the model or takes the store down.
 *   NODE_OPTIONS=--conditions=react-server npx tsx testing/serve.ts
 */
const provider = await new Provider().start(7843);
const world = oneNight();
await world.listen(7841);
const mem = memoryStore();
async function command([name, key, ...a]: string[]): Promise<unknown> {
  switch (name) {
    case "GET": return mem.get(key);
    case "MGET": return mem.mget([key, ...a]);
    case "GETDEL": return mem.take(key);
    case "SET": {
      const ttl = a.includes("EX") ? Number(a[a.indexOf("EX") + 1]) : undefined;
      if (a.includes("NX")) return (await mem.setNx(key, a[0], ttl ?? 1e9)) ? "OK" : null;
      await mem.set(key, a[0], ttl);
      return "OK";
    }
    case "DEL": await mem.del(key, ...a); return 1;
    case "INCRBY": return mem.incrByEx(key, Number(a[0]), 1e8);
    case "EXPIRE": return 1;
    case "SADD": await mem.join(key, a[0]); return 1;
    case "SREM": await mem.leave(key, ...a); return 1;
    case "SMEMBERS": return mem.members(key);
    default: throw new Error(`ERR unknown command ${name}`);
  }
}
let down = false;
http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c)).on("end", async () => {
    const send = (status: number, v: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(v));
    if (req.url === "/_") {
      if (req.method === "POST") {
        const o = JSON.parse(b) as { mood?: Mood; down?: boolean; delay?: number };
        if (o.mood) provider.mood = o.mood;
        if (o.delay !== undefined) provider.delay = o.delay;
        if (o.down !== undefined) down = o.down;
      }
      return void send(200, { keys: Object.fromEntries([...mem.data].map(([k, e]) => [k, e.v])), sets: Object.fromEntries([...mem.sets].map(([k, s]) => [k, [...s]])), calls: provider.calls.length, bodies: provider.calls.map((c) => c.body) });
    }
    if (down || req.headers.authorization !== "Bearer test-only") return void send(503, { error: "down" });
    const out: unknown[] = [];
    for (const c of JSON.parse(b) as string[][]) out.push(await command(c).then((result) => ({ result }), (e: Error) => ({ error: e.message })));
    send(200, out);
  });
}).listen(7844, "127.0.0.1", () => console.log("chain 7841, model 7843, store 7844"));
