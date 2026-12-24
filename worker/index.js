const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BODY_BYTES = 8_192;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 8;

/** @type {Map<string, { count: number, resetAt: number }>} */
const rateBuckets = new Map();

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

/**
 * @param {Response} response
 */
function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * @param {number} status
 * @param {Record<string, unknown>} body
 */
function json(status, body) {
  return withSecurityHeaders(
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }),
  );
}

/**
 * @param {string} value
 * @param {number} max
 */
function cleanText(value, max) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/**
 * @param {Request} request
 */
function clientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/**
 * @param {string} value
 */
async function hashValue(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * @param {string} key
 */
function checkRateLimit(key) {
  const now = Date.now();
  if (rateBuckets.size > 1000) {
    for (const [old, bucket] of rateBuckets) if (bucket.resetAt <= now) rateBuckets.delete(old);
  }
  const current = rateBuckets.get(key);

  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }

  if (current.count >= RATE_LIMIT) {
    return false;
  }

  current.count += 1;
  return true;
}

/**
 * @param {Request} request
 */
async function readJson(request) {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return { error: "Content-Type must be application/json." };
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return { error: "Request body is too large." };
  }

  try {
    return { data: JSON.parse(raw) };
  } catch {
    return { error: "Invalid JSON body." };
  }
}

/**
 * @param {string} email
 */
function isValidEmail(email) {
  return EMAIL_PATTERN.test(email) && email.length <= 254;
}

/**
 * @param {import("@cloudflare/workers-types").D1Database | undefined} db
 * @param {Request} request
 */
async function handleNewsletter(db, request) {
  if (!db) return json(503, { ok: false, error: "Database is not configured." });

  const parsed = await readJson(request);
  if (parsed.error) return json(400, { ok: false, error: parsed.error });

  const email = cleanText(parsed.data?.email, 254).toLowerCase();
  if (!email) return json(400, { ok: false, error: "Please enter your email address." });
  if (!isValidEmail(email)) {
    return json(400, { ok: false, error: "Enter a valid email like your@email.com." });
  }

  const id = crypto.randomUUID();
  const ip = clientIp(request);
  const ipHash = await hashValue(ip);
  const userAgent = cleanText(request.headers.get("user-agent") || "", 240);

  try {
    await db
      .prepare(
        `INSERT INTO newsletter_subscribers (id, email, source, user_agent, ip_hash)
         VALUES (?, ?, 'website', ?, ?)`,
      )
      .bind(id, email, userAgent, ipHash)
      .run();
  } catch (error) {
    const message = String(error?.message || error);
    if (message.includes("UNIQUE") || message.includes("constraint")) {
      return json(200, {
        ok: true,
        message: "You're already on the list. Watch your inbox for the next update.",
      });
    }
    console.error("newsletter insert failed", message);
    return json(500, { ok: false, error: "Could not save your subscription. Try again." });
  }

  return json(201, {
    ok: true,
    message: "You're subscribed. Watch your inbox for the next update.",
  });
}

/**
 * @param {import("@cloudflare/workers-types").D1Database | undefined} db
 * @param {Request} request
 */
async function handleJoin(db, request) {
  if (!db) return json(503, { ok: false, error: "Database is not configured." });

  const parsed = await readJson(request);
  if (parsed.error) return json(400, { ok: false, error: parsed.error });

  const name = cleanText(parsed.data?.name, 120);
  const email = cleanText(parsed.data?.email, 254).toLowerCase();
  const major = cleanText(parsed.data?.major, 120);
  const interest = cleanText(parsed.data?.interest, 500);

  if (!name) return json(400, { ok: false, error: "Please enter your name." });
  if (!email) return json(400, { ok: false, error: "Please enter your email address." });
  if (!isValidEmail(email)) {
    return json(400, { ok: false, error: "Enter a valid email like your@email.com." });
  }

  const id = crypto.randomUUID();
  const ipHash = await hashValue(clientIp(request));

  try {
    await db
      .prepare(
        `INSERT INTO join_requests (id, name, email, major, interest, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, name, email, major || null, interest || null, ipHash)
      .run();
  } catch (error) {
    console.error("join insert failed", String(error?.message || error));
    return json(500, { ok: false, error: "Could not save your request. Try again." });
  }

  return json(201, {
    ok: true,
    message: "Thanks! Officers will follow up within a few campus days.",
  });
}

/**
 * @param {import("@cloudflare/workers-types").D1Database | undefined} db
 * @param {Request} request
 */
async function handleContact(db, request) {
  if (!db) return json(503, { ok: false, error: "Database is not configured." });

  const parsed = await readJson(request);
  if (parsed.error) return json(400, { ok: false, error: parsed.error });

  const name = cleanText(parsed.data?.name, 120);
  const email = cleanText(parsed.data?.email, 254).toLowerCase();
  const message = cleanText(parsed.data?.message, 2000);

  if (!name) return json(400, { ok: false, error: "Please enter your name." });
  if (!email) return json(400, { ok: false, error: "Please enter your email address." });
  if (!isValidEmail(email)) {
    return json(400, { ok: false, error: "Enter a valid email like your@email.com." });
  }
  if (!message) return json(400, { ok: false, error: "Please enter a message." });

  const id = crypto.randomUUID();
  const ipHash = await hashValue(clientIp(request));

  try {
    await db
      .prepare(
        `INSERT INTO contact_messages (id, name, email, message, ip_hash)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(id, name, email, message, ipHash)
      .run();
  } catch (error) {
    console.error("contact insert failed", String(error?.message || error));
    return json(500, { ok: false, error: "Could not send your message. Try again." });
  }

  return json(201, {
    ok: true,
    message: "Message received. We'll get back to you soon.",
  });
}

/**
 * @param {Request} request
 * @param {{ DB?: import("@cloudflare/workers-types").D1Database, ASSETS: { fetch: typeof fetch } }} env
 */
async function handleApi(request, env) {
  const { pathname } = new URL(request.url);

  if (request.method === "OPTIONS") {
    return withSecurityHeaders(
      new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
        },
      }),
    );
  }

  if (request.method !== "POST") {
    return json(405, { ok: false, error: "Method not allowed." });
  }

  const ip = clientIp(request);
  if (!checkRateLimit(`${pathname}:${ip}`)) {
    return json(429, { ok: false, error: "Too many requests. Please wait a minute and try again." });
  }

  if (pathname === "/api/newsletter") return handleNewsletter(env.DB, request);
  if (pathname === "/api/join") return handleJoin(env.DB, request);
  if (pathname === "/api/contact") return handleContact(env.DB, request);

  return json(404, { ok: false, error: "Not found." });
}

export default {
  /**
   * @param {Request} request
   * @param {{ DB?: import("@cloudflare/workers-types").D1Database, ASSETS: { fetch: typeof fetch } }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      return handleApi(request, env);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse);
  },
};
