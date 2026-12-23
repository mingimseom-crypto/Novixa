// عرض وإرسال آراء العملاء
(() => {
  const list = document.getElementById("nx-reviews");
  const form = document.getElementById("nx-review-form");
  const status = document.getElementById("nx-review-status");
  const button = form.querySelector("button");

  function line(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text; // textContent بيمنع تنفيذ أي كود جوه الرأي
    return el;
  }

  async function load() {
    try {
      const res = await fetch("/api/reviews");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (!data.reviews.length) return list.replaceChildren(line("p", "لسه مفيش آراء، كن أول واحد."));
      list.replaceChildren(...data.reviews.map((r) => {
        const card = document.createElement("article");
        card.append(line("strong", `${r.name} ${"★".repeat(r.rating)}`), line("p", r.text));
        return card;
      }));
    } catch {
      list.replaceChildren(line("p", "الآراء مش متاحة دلوقتي."));
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    button.disabled = true;
    status.textContent = "جاري الإرسال...";
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await res.json();
      status.textContent = data.message ?? data.error;
      if (res.ok) form.reset();
    } catch {
      status.textContent = "تعذر الإرسال، جرب تاني.";
    } finally {
      button.disabled = false;
    }
  });

  load();
})();
