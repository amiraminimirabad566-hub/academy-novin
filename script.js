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

    const consent = document.getElementById("guardianConsent");
    if (!consent || !consent.checked) return;

    if (!FORM_ENDPOINT) {
      formNotice.textContent = "ارسال هنوز فعال نشده است. مدیر آکادمی باید نشانی اختصاصی فرم را پس از تنظیم عدم نگهداری اطلاعات وارد کند.";
      return;
    }

    const submitButton = contactForm.querySelector('button[type="submit"]');
    const originalButtonText = submitButton ? submitButton.textContent : "";
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "در حال ارسال...";
    }
    formNotice.textContent = "درخواست در حال ارسال است؛ لطفاً صفحه را نبندید.";

    try {
      const payload = new FormData(contactForm);
      payload.set("_subject", "درخواست جدید از وب‌سایت آکادمی نوین");
      payload.set("_url", window.location.href);

      const response = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Accept": "application/json" },
        body: payload
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) {
        throw new Error(result.error || "ارسال انجام نشد");
      }

      contactForm.reset();
      formNotice.textContent = "درخواست شما ارسال شد. مدیر آکادمی از طریق ایمیل آن را دریافت می‌کند. لطفاً برای پیگیری منتظر تماس بمانید.";
    } catch (error) {
      formNotice.textContent = "ارسال انجام نشد. لطفاً کمی بعد دوباره تلاش کنید یا از راه ارتباطی رسمی آکادمی پیگیری کنید.";
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalButtonText;
      }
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
