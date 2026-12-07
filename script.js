const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
const contactForm = document.getElementById("contactForm");
const formNotice = document.getElementById("formNotice");
const announcementList = document.getElementById("announcementList");
const API_BASE_URL = (window.ACADEMY_API_URL || "").replace(/\/$/, "");\nconst ADMIN_URL = (window.ACADEMY_ADMIN_URL || "").replace(/\/$/, "");\nconst adminLink = document.getElementById("adminLink");\nif (adminLink && ADMIN_URL) { adminLink.href = ADMIN_URL + "/admin/"; adminLink.hidden = false; }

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


const visitorCourse = document.getElementById("visitorCourse");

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
  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;
    if (!document.getElementById("guardianConsent").checked) return;
    formNotice.textContent = "ممنون! ظاهر فرم آماده است، اما ارسال واقعی هنوز فعال نشده؛ هیچ اطلاعاتی ذخیره یا ارسال نشد.";
    formNotice.setAttribute("role", "status");
  });
}
