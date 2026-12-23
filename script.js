(() => {
  // ===== الإعدادات =====
  const WHATSAPP = "";          // رقمك الدولي من غير + ، مثال: 2010XXXXXXXX
  const DAILY_CREDITS = 200;
  const IMAGE_COST = 20;        // تكلفة الصورة بالكريدت
  const SERVICES = [
    { id: "image",  name: "تصميم صورة بالـ AI حسب الوصف", price: 25 },
    { id: "video",  name: "مونتاج فيديو قصير", price: 50 },
    { id: "logo",   name: "تصميم لوجو احترافي", price: 75 },
    { id: "bot",    name: "برمجة بوتات ذكية", price: 180 },
    { id: "secure", name: "فحص وحماية وتسريع الموقع", price: 200 },
    { id: "social", name: "إدارة صفحات السوشيال ميديا", price: 300 },
    { id: "web",    name: "تصميم صفحة هبوط / موقع متكامل", price: 350 },
  ];
  const PACKS = [
    { name: "باقة الانطلاقة", ids: ["logo", "video", "social"] },
    { name: "باقة الحضور الرقمي", ids: ["web", "logo", "secure"] },
    { name: "الباقة المتكاملة", ids: ["web", "social", "bot", "secure"] },
  ];

  const root = document.getElementById("nx-pricing");
  const $ = (id) => root.querySelector("#" + id);
  const money = (n) => `${Number(n.toFixed(2))} جنيه`;
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());

  let state = { day: today(), credits: DAILY_CREDITS };
  try {
    const saved = JSON.parse(localStorage.getItem("nx-credits"));
    if (saved && typeof saved.credits === "number") state = saved;
  } catch {}

  // تجديد الرصيد مع بداية يوم جديد بتوقيت القاهرة
  function refresh() {
    if (state.day !== today()) state = { day: today(), credits: DAILY_CREDITS };
  }

  $("nx-services").innerHTML = SERVICES.map((s) =>
    `<label><span><input type="checkbox" value="${s.id}"> ${s.name}</span><span id="nx-price-${s.id}">${money(s.price)}</span></label>`
  ).join("");
  const boxes = [...root.querySelectorAll("#nx-services input")];

  function calc(ids) {
    const items = SERVICES.filter((s) => ids.includes(s.id)).map((s) => ({
      ...s,
      cost: s.id === "image" && state.credits >= IMAGE_COST ? 0 : s.price,
    }));
    const subtotal = items.reduce((sum, i) => sum + i.cost, 0);
    // الصورة المجانية مش بتتحسب ضمن الخدمات المدفوعة
    const discount = items.filter((i) => i.cost > 0).length >= 3 ? subtotal * 0.15 : 0;
    return { items, subtotal, discount, total: subtotal - discount };
  }

  function orderLink(title, r) {
    const text = [title, ...r.items.map((i) => `- ${i.name}: ${i.cost ? money(i.cost) : "مجاناً بالكريدت"}`), `الإجمالي: ${money(r.total)}`].join("\n");
    return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
  }

  function render() {
    refresh();
    $("nx-credits").textContent = state.credits;
    $("nx-fill").style.width = `${(state.credits / DAILY_CREDITS) * 100}%`;
    const can = state.credits >= IMAGE_COST;
    $("nx-use").disabled = !can;
    $("nx-use").textContent = can ? `جرّب: صمم صورة (-${IMAGE_COST} كريدت)` : "خلص رصيد النهارده";
    $("nx-price-image").textContent = can ? "مجاناً بالكريدت" : money(25);

    const r = calc(boxes.filter((b) => b.checked).map((b) => b.value));
    $("nx-subtotal").textContent = `المجموع: ${money(r.subtotal)}`;
    $("nx-discount").textContent = r.discount
      ? `خصم 15%: -${money(r.discount)}`
      : "اختار 3 خدمات مدفوعة أو أكتر وخد خصم 15%";
    $("nx-total").textContent = `الإجمالي: ${money(r.total)}`;
    const order = $("nx-order");
    order.href = orderLink("طلب جديد من نوفيكسا:", r);
    order.style.display = r.items.length ? "" : "none";

    $("nx-packs").innerHTML = PACKS.map((p) => {
      const pr = calc(p.ids);
      return `<div class="nx-card"><h3>${p.name}</h3>
        <p class="nx-muted">${pr.items.map((i) => i.name).join(" + ")}</p>
        <p><s>${money(pr.subtotal)}</s> <span class="nx-total">${money(pr.total)}</span></p>
        <a class="nx-btn" target="_blank" rel="noopener" href="${orderLink(p.name, pr)}">اطلب الباقة</a></div>`;
    }).join("");
  }

  $("nx-use").addEventListener("click", () => {
    refresh();
    if (state.credits >= IMAGE_COST) state.credits -= IMAGE_COST;
    try { localStorage.setItem("nx-credits", JSON.stringify(state)); } catch {}
    render();
  });
  boxes.forEach((b) => b.addEventListener("change", render));
  render();
})();

// ===== صندوق الشات =====
(() => {
  const form = document.getElementById("nx-form");
  const input = document.getElementById("nx-input");
  const log = document.getElementById("nx-log");
  const button = form.querySelector("button");

  function add(text, mine) {
    const p = document.createElement("p");
    p.textContent = text;
    if (mine) p.className = "nx-me";
    log.append(p);
    log.scrollTop = log.scrollHeight;
    return p;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message || button.disabled) return;
    add(message, true);
    input.value = "";
    button.disabled = true;
    const answer = add("بيكتب...");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await res.json();
      answer.textContent = data.reply ?? data.error;
    } catch {
      answer.textContent = "تعذر الاتصال، جرب تاني.";
    } finally {
      button.disabled = false;
    }
  });
})();
