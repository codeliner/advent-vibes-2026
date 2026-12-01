#!/usr/bin/env tsx
import http from "node:http";
import { initializeMessageFactory, messageFactory } from "@lib/message-factory/message-factory";
import { HeaderClock } from "@lib/system-clock/header-clock";
import { CryptoUuidGenerator } from "@lib/uuid-generator/crypto-uuid-generator";
import adventVibes from "../domain/advent-vibes/index.js";
import { services, SERVICE_KEY_SYSTEM_CLOCK } from "../domain/advent-vibes/services.js";
import {toPascalCase} from "../../bridge/naming";

// ── Clock setup ────────────────────────────────────────────────────────────────
// Replace the MachineClock in the service registry with a HeaderClock so that
// every component that calls services.get("system-clock") gets the per-request
// time injected from the X-Now header.
const headerClock = new HeaderClock();
services.set(SERVICE_KEY_SYSTEM_CLOCK, headerClock);

// Re-initialize the global message factory to use the same HeaderClock.
// messageFactory() reads clock.now() at the moment a message is created, so
// setting headerClock.setNow() before each dispatch is sufficient.
initializeMessageFactory(headerClock, new CryptoUuidGenerator());

// ── CORS helpers ───────────────────────────────────────────────────────────────
const CORS_HEADERS: http.OutgoingHttpHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-now",
  "Access-Control-Allow-Private-Network": "true",
};

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...CORS_HEADERS,
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

// ── Body reader ────────────────────────────────────────────────────────────────
function readBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

// ── Clock injection ────────────────────────────────────────────────────────────
const CONTEXT = "AdventVibes";

function injectClock(req: http.IncomingMessage): void {
  const raw = req.headers["x-now"];
  if (typeof raw === "string" && raw.length > 0) {
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      headerClock.setNow(parsed);
      return;
    }
  }

  // Fall back to wall clock if header is missing or invalid.
  headerClock.setNow(new Date());
}

// ── Route handlers ─────────────────────────────────────────────────────────────

/**
 * POST /calls
 *
 * Body: { door: number, seq: number, type: string, data: object }
 * Prefixes "AdventVibes." onto the type name and dispatches a command.
 *
 * Returns:
 *   { ok: true }
 *   { ok: false, reason: string }
 *   { ok: false, reason: "unknown" }  — for unrecognised type
 */
async function handleCalls(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  let body: any;
  try {
    body = await readBody(req);
  } catch {
    sendJson(res, 400, { ok: false, reason: "bad-request" });
    return;
  }

  const { type, data } = body ?? {};
  if (typeof type !== "string" || type.length === 0) {
    sendJson(res, 400, { ok: false, reason: "bad-request" });
    return;
  }

  const commandName = `${CONTEXT}.${type}`;
  const command = messageFactory().makeCommand(commandName, data ?? {}, {});

  try {
    const domainResponse = await adventVibes.handle(command);

    if(typeof domainResponse === "boolean") {
      sendJson(res, 200, { ok: domainResponse });
    } else {
      sendJson(res, 200, { ok: true, reason: domainResponse });
    }
  } catch (err: any) {
    // NotFoundError means the command type is unknown (not registered yet).
    if (err?.name === "NotFoundError" || /unknown/i.test(err?.message ?? "")) {
      sendJson(res, 200, { ok: false, reason: "unknown" });
      return;
    }
    // Domain-level rejection: the error message is the reason short-word.
    const reason = typeof err?.message === "string" ? err.message : "error";
    sendJson(res, 200, { ok: false, reason: reason });
  }
}

/**
 * POST /ask
 *
 * Body: { question: string, args: object }
 * Prefixes "AdventVibes." onto the question name and resolves a query.
 *
 * Returns:
 *   { answer: <any> }
 *   { answer: null }  — for unrecognised question
 */
async function handleAsk(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  let body: any;
  try {
    body = await readBody(req);
  } catch {
    sendJson(res, 400, { ok: false, reason: "bad-request" });
    return;
  }

  const { question, args } = body ?? {};
  if (typeof question !== "string" || question.length === 0) {
    sendJson(res, 200, { answer: null });
    return;
  }

  const queryName = `${CONTEXT}.${toPascalCase(question)}`;
  const query = messageFactory().makeQuery(queryName, args ?? {}, {});

  try {
    const result = await adventVibes.resolve(query);
    sendJson(res, 200, { answer: result });
  } catch {
    // Unknown question or resolution failure → null answer per contract.
    sendJson(res, 200, { answer: null });
  }
}

// ── Server ─────────────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  // Inject clock from header before doing anything else.
  injectClock(req);

  const method = req.method?.toUpperCase();
  const url = req.url ?? "/";

  // CORS preflight
  if (method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  if (method === "POST" && url === "/calls") {
    await handleCalls(req, res);
    return;
  }

  if (method === "POST" && url === "/ask") {
    await handleAsk(req, res);
    return;
  }

  sendJson(res, 404, { error: "not-found" });
});

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

server.listen(PORT, () => {
  console.log(`AdventVibes HTTP API listening on http://localhost:${PORT}`);
});
