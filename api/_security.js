// أدوات الحماية المشتركة. الملف اللي اسمه بيبدأ بـ _ مش بيتحول لرابط على Vercel
import { createHash, timingSafeEqual } from "node:crypto";

const WINDOW_MS = 60000;
const hits = new Map();

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasRedis = Boolean(REDIS_URL && REDIS_TOKEN);

export async function redis(commands) {
  const response = await fetch(`${REDIS_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`Redis ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data) || data.some((item) => item.error)) throw new Error("Redis command failed");
  return data.map((item) => item.result);
}

// بنخزن بصمة الـ IP مش الـ IP نفسه
export function clientId(req) {
  const ip = req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "unknown";
  return createHash("sha256").update(String(ip)).digest("hex").slice(0, 24);
}

function localCount(key, windowMs) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  let entry = hits.get(key);
  if (!entry || now >= entry.reset) {
    entry = { count: 0, reset: now + windowMs };
    hits.set(key, entry);
  }
  return ++entry.count;
}

// true لو الحد اتعدى. بيستخدم ذاكرة السيرفر، وكمان Redis لو متظبط
export async function overLimit(key, max, windowMs = WINDOW_MS) {
  if (localCount(key, windowMs) > max) return true;
  if (!hasRedis) return false;
  try {
    const slot = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
    const [count] = await redis([["INCR", slot], ["EXPIRE", slot, Math.ceil(windowMs / 1000) * 2]]);
    return count > max;
  } catch (error) {
    console.error("Shared limit unavailable:", error);
    return false;
  }
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

// فحوصات أي طلب بيغير أو بيبعت بيانات. بترجع true لو الطلب اترفض
export function rejected(req, res) {
  const origin = req.headers.origin;
  const fetchSite = req.headers["sec-fetch-site"];
  if (!origin || hostOf(origin) !== req.headers.host || (fetchSite && fetchSite !== "same-origin")) {
    res.status(403).json({ error: "طلب غير مسموح." });
    return true;
  }
  if (!String(req.headers["content-type"] || "").startsWith("application/json")) {
    res.status(415).json({ error: "ابعت البيانات بصيغة JSON." });
    return true;
  }
  if (Number(req.headers["content-length"] || 0) > 16000) {
    res.status(413).json({ error: "حجم الطلب كبير." });
    return true;
  }
  return false;
}

export function readBody(req) {
  try {
    return req.body && typeof req.body === "object" ? req.body : {};
  } catch {
    return {};
  }
}

// مقارنة كلمة سر الأدمن من غير ما وقت الرد يكشف حاجة
export function isAdmin(req) {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || expected.length < 20) return false;
  const given = String(req.headers.authorization || "").replace(/^Bearer /, "");
  const hash = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(given), hash(expected));
}
