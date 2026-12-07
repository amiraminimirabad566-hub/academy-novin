const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
const contactForm = document.getElementById("contactForm");
const formNotice = document.getElementById("formNotice");
const announcementList = document.getElementById("announcementList");
const API_BASE_URL = (window.ACADEMY_API_URL || "").replace(/\/$/, "");

if (menuToggle && mainNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "بستن منو" : "باز کردن منو");
    menuToggle.textContent = isOpen ? "×" : "☰";
  });
  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "باز کردن منو");
      menuToggle.textContent = "☰";
    });
  });
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mainNav && menuToggle) {
    mainNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "باز کردن منو");
    menuToggle.textContent = "☰";
  }
});

if (announcementList && API_BASE_URL) {
  fetch(`${API_BASE_URL}/api/announcements/`)
    .then((response) => {
      if (!response.ok) throw new Error("announcement request failed");
      return response.json();
    })
    .then(({ results }) => {
      if (!results || results.length === 0) return;
      announcementList.replaceChildren();
      results.forEach((item) => {
        const article = document.createElement("article");
        article.className = "announcement-card";
        const title = document.createElement("h3");
        title.textContent = item.title;
        const body = document.createElement("p");
        body.textContent = item.body;
        const date = document.createElement("time");
        date.dateTime = item.publish_at;
        date.textContent = new Date(item.publish_at).toLocaleDateString("fa-IR");
        article.append(title, body, date);
        announcementList.append(article);
      });
    })
    .catch(() => {
      announcementList.textContent = "در حال حاضر دریافت اطلاعیه‌ها ممکن نیست.";
    });
}

if (contactForm && formNotice) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;
    if (!API_BASE_URL) {
      formNotice.textContent = "سامانه ثبت درخواست هنوز به سرور متصل نشده است؛ هیچ اطلاعاتی ارسال نشد.";
      formNotice.setAttribute("role", "status");
      return;
    }
    const submitButton = contactForm.querySelector('button[type="submit"]');
    const data = new FormData(contactForm);
    const payload = {
      guardian_name: data.get("guardian_name"),
      guardian_phone: data.get("guardian_phone"),
      learner_first_name: data.get("learner_first_name"),
      course_id: data.get("course_id"),
      note: data.get("note"),
      guardian_consent: document.getElementById("guardianConsent").checked,
      website: data.get("website")
    };
    submitButton.disabled = true;
    submitButton.textContent = "در حال ارسال...";
    formNotice.textContent = "در حال ارسال درخواست امن...";
    try {
      const response = await fetch(`${API_BASE_URL}/api/enrollments/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "ارسال درخواست انجام نشد.");
      formNotice.textContent = result.message || "درخواست ثبت شد.";
      contactForm.reset();
    } catch (error) {
      formNotice.textContent = error.message || "ارتباط با سرور برقرار نشد.";
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = 'ارسال درخواست <span>←</span>';
      formNotice.setAttribute("role", "status");
    }
  });
}
