const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
const contactForm = document.getElementById("contactForm");
const formNotice = document.getElementById("formNotice");
const announcementList = document.getElementById("announcementList");
const API_BASE_URL = (window.ACADEMY_API_URL || "").replace(/\/$/, "");
const ADMIN_URL = (window.ACADEMY_ADMIN_URL || "").replace(/\/$/, "");
const FORM_ENDPOINT = (window.ACADEMY_FORM_ENDPOINT || "").trim();
const adminLink = document.getElementById("adminLink");

if (adminLink && ADMIN_URL) {
  adminLink.href = "manager.html";
}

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


/* Load manager-uploaded course images when the live API is connected. */
if (API_BASE_URL) {
  fetch(`${API_BASE_URL}/api/courses/`)
    .then((response) => {
      if (!response.ok) throw new Error("course image request failed");
      return response.json();
    })
    .then(({ results }) => {
      (results || []).forEach((course) => {
        if (!course.image_url) return;
        const offeringList = document.querySelector(`.offering-list[data-category-id="${course.id}"]`);
        const card = offeringList && offeringList.closest(".course-card");
        const image = card && card.querySelector(".course-card-media img");
        if (image) {
          image.src = course.image_url;
          image.alt = `تصویر ${course.title}`;
        }
      });
    })
    .catch(() => {
      /* Keep the built-in local course illustrations if the API is unavailable. */
    });
}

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
    const submitButton = contactForm.querySelector('button[type="submit"]');
    const original = submitButton ? submitButton.textContent : "";
    if (submitButton) { submitButton.disabled = true; submitButton.textContent = "در حال ارسال…"; }
    formNotice.textContent = "درخواست در حال ثبت است…";
    try {
      const payload = Object.fromEntries(new FormData(contactForm));
      payload.guardian_consent = Boolean(contactForm.querySelector('[name="guardian_consent"]')?.checked);
      const response = await fetch(`${API_BASE_URL}/api/contact-inquiry`, {
        method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "ثبت درخواست انجام نشد.");
      contactForm.reset();
      formNotice.textContent = result.message || "درخواست شما ثبت شد.";
    } catch (error) {
      formNotice.textContent = error.message || "ارتباط با سامانه برقرار نشد. کمی بعد دوباره تلاش کنید.";
    } finally {
      if (submitButton) { submitButton.disabled = false; submitButton.textContent = original; }
    }
  });
}

/* Stage 2: preselect the matching course when a visitor asks for its details. */
document.querySelectorAll("[data-course-select]").forEach((link) => {
  link.addEventListener("click", () => {
    const courseSelect = document.getElementById("visitorCourse");
    if (courseSelect) {
      courseSelect.value = link.dataset.courseSelect || "";
      courseSelect.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
});

/* Stage 4: filter the course catalog by category. */
const courseFilterButtons = document.querySelectorAll("[data-course-filter]");
const courseCards = document.querySelectorAll(".course-card[data-course-category]");
const courseFilterStatus = document.getElementById("courseFilterStatus");

if (courseFilterButtons.length && courseCards.length) {
  courseFilterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const selected = button.dataset.courseFilter;
      let visibleCount = 0;

      courseCards.forEach((card) => {
        const show = selected === "all" || card.dataset.courseCategory === selected;
        card.hidden = !show;
        if (show) visibleCount += 1;
      });

      courseFilterButtons.forEach((item) => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });

      if (courseFilterStatus) {
        const label = button.textContent.trim().replace(/۴/g, "").trim();
        courseFilterStatus.textContent = selected === "all"
          ? "نمایش همه " + visibleCount + " دوره آموزشی"
          : "نمایش " + visibleCount + " دوره در دسته «" + label + "»";
      }
    });
  });
}


/* Load published gallery photos uploaded by an administrator. */
const galleryGrid = document.getElementById("galleryGrid");
if (galleryGrid && API_BASE_URL) {
  fetch(`${API_BASE_URL}/api/gallery/`)
    .then((response) => {
      if (!response.ok) throw new Error("gallery request failed");
      return response.json();
    })
    .then(({ results }) => {
      if (!Array.isArray(results) || !results.length) return;
      galleryGrid.replaceChildren();
      results.forEach((photo) => {
        const link = document.createElement("a");
        link.className = "gallery-item";
        link.href = photo.image_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const image = document.createElement("img");
        image.src = photo.image_url;
        image.alt = photo.title || "تصویر گالری آکادمی";
        image.loading = "lazy";
        image.decoding = "async";
        const caption = document.createElement("span");
        caption.className = "gallery-caption";
        const title = document.createElement("strong");
        title.textContent = photo.title || "تصویر آکادمی";
        caption.append(title);
        if (photo.caption) {
          const detail = document.createElement("small");
          detail.textContent = photo.caption;
          caption.append(detail);
        }
        link.append(image, caption);
        galleryGrid.append(link);
      });
    })
    .catch(() => {
      /* Keep local fallback gallery images if the API is unavailable. */
    });
}


/* Public academy directory: teachers, available classes and approved reviews. */
function addText(parent, tag, value, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = value || "";
  parent.append(el);
  return el;
}
function showEmpty(host, text) {
  host.replaceChildren();
  addText(host, "p", text, "dynamic-empty");
}
async function loadTeachers() {
  const host = document.getElementById("teacherGrid");
  if (!host || !API_BASE_URL) return;
  try {
    const r = await fetch(`${API_BASE_URL}/api/instructors`, { cache: "no-store" });
    if (!r.ok) throw new Error();
    const data = await r.json();
    const rows = data.results || [];
    if (!rows.length) return showEmpty(host, "معرفی مدرس‌ها پس از ثبت مشخصات و سوابق واقعی در پنل مدیریت نمایش داده می‌شود.");
    host.replaceChildren();
    rows.forEach((teacher) => {
      const card = document.createElement("article");
      card.className = "teacher-card";
      addText(card, "span", teacher.specialty || "مدرس آکادمی", "teacher-specialty");
      addText(card, "h3", teacher.full_name, "teacher-name");
      addText(card, "p", teacher.bio || "اطلاعات تکمیلی این مدرس به‌زودی اعلام می‌شود.", "teacher-bio");
      host.append(card);
    });
  } catch (_) { showEmpty(host, "دریافت اطلاعات مدرس‌ها موقتاً ممکن نیست."); }
}
async function loadActiveClasses() {
  const host = document.getElementById("activeClassGrid");
  if (!host || !API_BASE_URL) return;
  try {
    const r = await fetch(`${API_BASE_URL}/api/offerings`, { cache: "no-store" });
    if (!r.ok) throw new Error();
    const data = await r.json();
    const rows = data.results || [];
    if (!rows.length) return showEmpty(host, "هنوز کلاس فعالی برای ثبت‌نام منتشر نشده است. برای اطلاع از برنامه‌های بعدی درخواست راهنمایی بفرستید.");
    host.replaceChildren();
    rows.forEach((item) => {
      const card = document.createElement("article");
      card.className = "active-class-card";
      addText(card, "span", item.category_title || "دوره آموزشی", "active-class-category");
      addText(card, "h3", item.title, "active-class-title");
      if (item.description) addText(card, "p", item.description, "active-class-description");
      const details = document.createElement("dl");
      const entries = [
        ["مدرس", item.instructor || "اعلام نشده"],
        ["زمان", item.schedule || "اعلام نشده"],
        ["مدت", item.duration || "اعلام نشده"],
        ["شهریه", item.price ? item.price + " تومان" : "اعلام نشده"],
        ["ظرفیت باقی‌مانده", item.seats_remaining == null ? "ظرفیت اعلام نشده" : Number(item.seats_remaining).toLocaleString("fa-IR") + " نفر"]
      ];
      entries.forEach(([k,v]) => {
        const wrap = document.createElement("div");
        addText(wrap, "dt", k);
        addText(wrap, "dd", v);
        details.append(wrap);
      });
      card.append(details);
      const link = document.createElement("a");
      link.className = "course-card-link";
      link.href = "#contact";
      link.textContent = "درخواست اطلاعات و ثبت‌نام ←";
      card.append(link);
      host.append(card);
    });
  } catch (_) { showEmpty(host, "دریافت برنامه کلاس‌ها موقتاً ممکن نیست."); }
}
async function loadApprovedReviews() {
  const host = document.getElementById("reviewGrid");
  if (!host || !API_BASE_URL) return;
  try {
    const r = await fetch(`${API_BASE_URL}/api/reviews`, { cache: "no-store" });
    if (!r.ok) throw new Error();
    const data = await r.json();
    const rows = data.results || [];
    if (!rows.length) return showEmpty(host, "هنوز نظری برای نمایش تأیید نشده است. نظرهای واقعی پس از بررسی مدیر در اینجا قرار می‌گیرند.");
    host.replaceChildren();
    rows.forEach((review) => {
      const card = document.createElement("article");
      card.className = "review-card";
      addText(card, "div", "★".repeat(Math.max(1, Math.min(5, Number(review.rating) || 5))), "review-stars");
      addText(card, "blockquote", review.body, "review-body");
      addText(card, "strong", review.display_name, "review-author");
      addText(card, "small", [review.relation, review.course].filter(Boolean).join(" · "), "review-meta");
      host.append(card);
    });
  } catch (_) { showEmpty(host, "دریافت نظرها موقتاً ممکن نیست."); }
}
const reviewForm = document.getElementById("reviewForm");
if (reviewForm) {
  reviewForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const notice = document.getElementById("reviewNotice");
    if (!reviewForm.reportValidity()) return;
    const button = reviewForm.querySelector('button[type="submit"]');
    button.disabled = true;
    notice.textContent = "در حال ارسال نظر…";
    try {
      const payload = Object.fromEntries(new FormData(reviewForm));
      const r = await fetch(`${API_BASE_URL}/api/reviews`, {
        method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(result.error || "ارسال نظر انجام نشد.");
      reviewForm.reset();
      notice.textContent = result.message || "نظر شما برای بررسی ثبت شد.";
    } catch (error) { notice.textContent = error.message || "ارسال نظر انجام نشد."; }
    finally { button.disabled = false; }
  });
}
loadTeachers();
loadActiveClasses();
loadApprovedReviews();
