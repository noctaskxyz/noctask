import http from "node:http";

/* A stand-in for the model router on this computer. It answers in the documented form of its Responses API and can misbehave in every way the site must survive. */
export type Mood = "good" | "invents" | "talks" | "wrong-usage" | "no-usage" | "huge-usage" | "dear" | "wrong-cost" | "fails" | "busy" | "no-credit" | "blocked" | "bad-request" | "bad-key" | "no-endpoint" | "error-in-200" | "failed-in-200" | "slow" | "cut" | "refuses" | "garbage" | "stream";
const USED = { input_tokens: 900, output_tokens: 80 };
/** Refusals with a status of their own, in the form the router documents. */
const STATUS: Partial<Record<Mood, number>> = { "bad-request": 400, "bad-key": 401, "no-credit": 402, blocked: 403, "no-endpoint": 404, busy: 429, fails: 500 };
export class Provider {
  mood: Mood = "good";
  calls: { body: string; auth: string }[] = [];
  open = 0;
  most = 0;
  delay = 0;
  url = "";
  server: http.Server;
  constructor() {
    this.server = http.createServer((req, res) => {
      let b = "";
      req.on("data", (c) => (b += c)).on("end", async () => {
        this.calls.push({ body: b, auth: String(req.headers.authorization) });
        this.most = Math.max(this.most, ++this.open);
        if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
        this.open--;
        this.answer(b, res);
      });
    });
  }
  private answer(b: string, res: http.ServerResponse) {
    const facts = JSON.parse(JSON.parse(b).input[1].content) as { id: string; text: string }[];
    const first = facts[0];
    const send = (status: number, body: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const reply = (text: string, extra: object = {}) => send(200, { id: "resp_1", status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }], error: null, usage: { ...USED, cost: 0.00013 }, ...extra });
    const good = [first.id];
    if (this.mood === "slow") return; // never answers
    const status = STATUS[this.mood];
    if (status) return void send(status, { error: { code: status, message: "refused" } });
    if (this.mood === "error-in-200") return void send(200, { id: "gen-1", error: { code: 502, message: "Provider disconnected" } });
    // Even a usable answer and a count of tokens do not make a failure safe to price.
    if (this.mood === "failed-in-200") return reply(JSON.stringify({ top: good }), { status: "failed", error: { code: "server_error", message: "Provider disconnected" }, error_type: "provider_unavailable" });
    if (this.mood === "dear") return reply(JSON.stringify({ top: good }), { usage: { ...USED, cost: 0.02 } });
    if (this.mood === "wrong-cost") return reply(JSON.stringify({ top: good }), { usage: { ...USED, cost: "free" } });
    if (this.mood === "garbage") return void res.writeHead(200).end("<html>");
    if (this.mood === "stream") return void res.writeHead(200, { "content-type": "text/event-stream" }).end('event: response.created\ndata: {"type":"response.created"}\n\n');
    if (this.mood === "cut") return reply('{"lines":[{"te', { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } });
    if (this.mood === "refuses") return void send(200, { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "No." }] }], usage: { input_tokens: 900, output_tokens: 5 } });
    if (this.mood === "invents") return reply(JSON.stringify({ top: [...good, "The price rose 340.0% overnight.", "You should buy more now."] }));
    if (this.mood === "talks") return reply(JSON.stringify({ lines: [{ text: "The price rose 340.0% overnight.", facts: ["price"] }], text: "You should buy more now." }));
    if (this.mood === "wrong-usage") return reply(JSON.stringify({ top: good }), { usage: { input_tokens: -5, output_tokens: "many" } });
    if (this.mood === "no-usage") return reply(JSON.stringify({ top: good }), { usage: undefined });
    if (this.mood === "huge-usage") return reply(JSON.stringify({ top: good }), { usage: { input_tokens: 2_000_000, output_tokens: 500 } });
    reply(JSON.stringify({ top: good }));
  }
  async start(port = 0) {
    await new Promise<void>((r) => this.server.listen(port, "127.0.0.1", r));
    this.url = `http://127.0.0.1:${(this.server.address() as { port: number }).port}/api/v1/responses`;
    return this;
  }
  stop() {
    this.server.closeAllConnections();
    return new Promise((r) => this.server.close(r));
  }
}
