// Local JSON-RPC relay: lets the Hardhat fork reach Monad through environments
// where outbound traffic must go via an HTTP proxy.
import http from "node:http";

const upstream = process.env.UPSTREAM_RPC || "https://rpc.monad.xyz";
const port = Number(process.env.RELAY_PORT || 8547);

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    try {
      const r = await fetch(upstream, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: Buffer.concat(chunks),
      });
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: String(e) } }));
    }
  })
  .listen(port, "127.0.0.1", () => console.log(`relay on http://127.0.0.1:${port} -> ${upstream}`));
