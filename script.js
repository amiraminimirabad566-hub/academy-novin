const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");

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

const contactForm = document.getElementById("contactForm");
const formNotice = document.getElementById("formNotice");

if (contactForm && formNotice) {
  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    formNotice.textContent = "این فقط نسخه نمایشی فرم است؛ هیچ اطلاعاتی ارسال یا ذخیره نشد. برای فعال‌سازی ثبت درخواست باید فرم به سرور امن متصل شود.";
    formNotice.setAttribute("role", "status");
  });
}

// Keep the navigation usable on small screens and close it with Escape.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mainNav && menuToggle) {
    mainNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "باز کردن منو");
    menuToggle.textContent = "☰";
  }
});
