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
const offeringLists = document.querySelectorAll(".offering-list");

function addOfferingDetail(container, label, value) {
  if (!value) return;
  const line = document.createElement("p");
  line.className = "offering-meta";
  const strong = document.createElement("strong");
  strong.textContent = label + ": ";
  line.append(strong, document.createTextNode(value));
  container.append(line);
}

if (API_BASE_URL && visitorCourse && offeringLists.length) {
  fetch(`${API_BASE_URL}/api/offerings/`)
    .then((response) => {
      if (!response.ok) throw new Error("دریافت کلاس‌ها انجام نشد.");
      return response.json();
    })
    .then(({ results }) => {
      visitorCourse.replaceChildren();
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "انتخاب کلاس موردنظر";
      visitorCourse.append(placeholder);

      offeringLists.forEach((list) => {
        list.replaceChildren();
      });

      (results || []).forEach((item) => {
        const option = document.createElement("option");
        option.value = String(item.id);
        option.textContent = item.category_title + " — " + item.title;
        visitorCourse.append(option);

        const list = document.querySelector(`.offering-list[data-category-id="${item.category_id}"]`);
        if (!list) return;
        const card = document.createElement("div");
        card.className = "offering-item";
        const title = document.createElement("h4");
        title.textContent = item.title;
        card.append(title);
        if (item.description) {
          const description = document.createElement("p");
          description.className = "offering-description";
          description.textContent = item.description;
          card.append(description);
        }
        addOfferingDetail(card, "مدت", item.duration);
        addOfferingDetail(card, "هزینه", item.price);
        addOfferingDetail(card, "زمان", item.schedule);
        addOfferingDetail(card, "مدرس", item.instructor);
        if (item.capacity !== null && item.capacity !== undefined) {
          addOfferingDetail(card, "ظرفیت", String(item.capacity) + " نفر");
        }
        const choose = document.createElement("button");
        choose.type = "button";
        choose.className = "offering-choose";
        choose.textContent = "درخواست این کلاس";
        choose.addEventListener("click", () => {
          visitorCourse.value = String(item.id);
          document.getElementById("contact").scrollIntoView({ behavior: "smooth" });
          visitorCourse.focus({ preventScroll: true });
        });
        card.append(choose);
        list.append(card);
      });

      offeringLists.forEach((list) => {
        if (!list.children.length) {
          const empty = document.createElement("span");
          empty.className = "offering-empty";
          empty.textContent = "هنوز کلاسی برای نمایش ثبت نشده است.";
          list.append(empty);
        }
      });
    })
    .catch(() => {
      offeringLists.forEach((list) => {
        list.textContent = "فعلاً امکان دریافت فهرست کلاس‌ها وجود ندارد.";
      });
    });
} else if (visitorCourse) {
  visitorCourse.innerHTML = '<option value="">سامانه کلاس‌ها هنوز فعال نشده است</option>';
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
      offering_id: data.get("offering_id"),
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
