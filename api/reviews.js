// آراء العملاء: أي رأي جديد بيستنى موافقتك قبل ما يظهر
import { randomUUID } from "node:crypto";
import { clientId, hasRedis, isAdmin, overLimit, readBody, redis, rejected } from "./_security.js";

const PENDING = "reviews:pending";
const APPROVED = "reviews:approved";

const parse = (list) => list.map((item) => JSON.parse(item));
const clean = (value) => (typeof value === "string" ? value.replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, " ").trim() : "");

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "PATCH"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).json({ error: "طريقة الطلب غير مسموحة." });
  }
  if (req.method !== "GET" && rejected(req, res)) return;

  try {
    if (await overLimit(`rev:${clientId(req)}`, 30)) {
      return res.status(429).json({ error: "طلبات كتير، استنى دقيقة." });
    }
    if (!hasRedis) {
      return res.status(503).json({ error: "قسم الآراء لسه بيتفعّل." });
    }

    const wantsAdmin = req.method === "PATCH" || req.headers.authorization !== undefined;
    if (wantsAdmin) {
      // 5 محاولات بس كل 15 دقيقة لكلمة السر الغلط
      if (!isAdmin(req)) {
        const blocked = await overLimit(`admin-fail:${clientId(req)}`, 5, 900000);
        return res.status(blocked ? 429 : 401).json({ error: "غير مصرح." });
      }
    }

    if (req.method === "GET") {
      if (wantsAdmin) {
        const [pending, approved] = await redis([["LRANGE", PENDING, 0, 199], ["LRANGE", APPROVED, 0, 99]]);
        return res.status(200).json({ pending: parse(pending), approved: parse(approved) });
      }
      const [approved] = await redis([["LRANGE", APPROVED, 0, 29]]);
      // كاش دقيقة على الـ CDN عشان الزحمة
      res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60");
      return res.status(200).json({ reviews: parse(approved) });
    }

    const body = readBody(req);

    if (req.method === "PATCH") {
      if (!["approve", "delete"].includes(body.action) || typeof body.id !== "string") {
        return res.status(400).json({ error: "طلب غير صحيح." });
      }
      const [pending, approved] = await redis([["LRANGE", PENDING, 0, 199], ["LRANGE", APPROVED, 0, 99]]);
      const find = (list) => list.find((item) => JSON.parse(item).id === body.id);
      const waiting = find(pending);
      const item = waiting || find(approved);
      if (!item) return res.status(404).json({ error: "الرأي مش موجود." });

      const commands = [["LREM", waiting ? PENDING : APPROVED, 1, item]];
      if (body.action === "approve" && waiting) {
        commands.push(["LPUSH", APPROVED, item], ["LTRIM", APPROVED, 0, 99]);
      }
      await redis(commands);
      return res.status(200).json({ ok: true });
    }

    // POST: رأي جديد
    const thanks = { ok: true, message: "شكراً! رأيك هيظهر بعد المراجعة." };
    if (body.website) return res.status(200).json(thanks); // فخ للبوتات: حقل مخفي

    const name = clean(body.name);
    const text = clean(body.text);
    const rating = Number(body.rating);
    if (name.length < 2 || name.length > 40 || text.length < 5 || text.length > 500 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "اكتب اسمك ورأيك (5 حروف على الأقل) واختار تقييم." });
    }
    if (/https?:|www\./i.test(name + text)) {
      return res.status(400).json({ error: "مش مسموح بالروابط في الرأي." });
    }
    if (await overLimit(`rev-post:${clientId(req)}`, 3, 86400000)) {
      return res.status(429).json({ error: "وصلت للحد الأقصى للآراء النهارده." });
    }
    const [waitingCount] = await redis([["LLEN", PENDING]]);
    if (waitingCount >= 200) {
      return res.status(429).json({ error: "في آراء كتير مستنية المراجعة، جرب بعدين." });
    }
    const review = { id: randomUUID(), name, text, rating, date: new Date().toISOString().slice(0, 10) };
    await redis([["LPUSH", PENDING, JSON.stringify(review)]]);
    return res.status(200).json(thanks);
  } catch (error) {
    console.error("Reviews error:", error);
    return res.status(500).json({ error: "حصل خطأ، جرب تاني بعد شوية." });
  }
}
