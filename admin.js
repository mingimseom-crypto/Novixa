// صفحة الأدمن: كلمة السر في الذاكرة بس ومش بتتحفظ
(() => {
  const form = document.getElementById("nx-login");
  const input = document.getElementById("nx-token");
  const status = document.getElementById("nx-admin-status");
  const list = document.getElementById("nx-admin-list");
  let token = "";

  async function call(method, body) {
    const res = await fetch("/api/reviews", {
      method,
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }

  function card(review, waiting) {
    const el = document.createElement("article");
    const title = document.createElement("strong");
    title.textContent = `${waiting ? "مستني" : "منشور"} | ${review.name} (${review.rating}/5) ${review.date}`;
    const text = document.createElement("p");
    text.textContent = review.text;
    el.append(title, text);
    const actions = waiting ? [["approve", "وافق"], ["delete", "امسح"]] : [["delete", "امسح"]];
    for (const [action, label] of actions) {
      const button = document.createElement("button");
      button.textContent = label;
      button.addEventListener("click", async () => {
        try {
          await call("PATCH", { action, id: review.id });
          await load();
        } catch (error) {
          status.textContent = error.message;
        }
      });
      el.append(button, " ");
    }
    return el;
  }

  async function load() {
    const data = await call("GET");
    status.textContent = `${data.pending.length} رأي مستني المراجعة`;
    list.replaceChildren(...data.pending.map((r) => card(r, true)), ...data.approved.map((r) => card(r, false)));
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    token = input.value.trim();
    try {
      await load();
    } catch (error) {
      status.textContent = error.message;
    }
  });
})();
