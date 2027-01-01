(() => {
  const apiBase = (window.ACADEMY_API_URL || "").replace(/\/$/, "");
  const authView = document.getElementById("authView");
  const accountView = document.getElementById("accountView");
  const message = document.getElementById("accountMessage");
  const registerForm = document.getElementById("registerForm");
  const loginForm = document.getElementById("loginForm");
  const historyBox = document.getElementById("enrollmentHistory");
  const submitButton = document.querySelector("#accountEnrollmentForm button[type=submit]");
  const TOKEN_KEY = "novin_academy_session";

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }
  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch (_) { return ""; }
  }
  function saveToken(token) {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch (_) {
      throw new Error("ذخیره نشست در این مرورگر ممکن نیست؛ تنظیمات حریم خصوصی مرورگر را بررسی کنید.");
    }
  }
  async function api(path, options = {}) {
    if (!apiBase) throw new Error("سامانه حساب کاربری هنوز به سرور متصل نشده است.");
    const method = (options.method || "GET").toUpperCase();
    const headers = Object.assign({ "Accept": "application/json" }, options.headers || {});
    if (options.body) headers["Content-Type"] = "application/json";
    const token = getToken();
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(apiBase + path, Object.assign({}, options, {
      method,
      headers,
      credentials: "omit",
      cache: "no-store"
    }));
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && !/\/login\/?$/.test(path) && !/\/register\/?$/.test(path)) saveToken("");
      throw new Error(data.error || "درخواست انجام نشد. دوباره تلاش کنید.");
    }
    return data;
  }
  function switchTab(tab) {
    const register = tab === "register";
    registerForm.hidden = !register;
    loginForm.hidden = register;
    document.getElementById("showRegister").setAttribute("aria-selected", String(register));
    document.getElementById("showLogin").setAttribute("aria-selected", String(!register));
    showMessage("");
  }
  document.getElementById("showRegister").addEventListener("click", () => switchTab("register"));
  document.getElementById("showLogin").addEventListener("click", () => switchTab("login"));

  function renderAccount(data) {
    authView.hidden = true;
    accountView.hidden = false;
    document.getElementById("welcomeName").textContent = "سلام، " + data.account.full_name;
    document.getElementById("accountMeta").textContent = data.account.email + " | " + data.account.phone;
    historyBox.replaceChildren();
    if (!data.enrollments || !data.enrollments.length) {
      historyBox.textContent = "هنوز درخواستی ثبت نکرده‌اید.";
    } else {
      data.enrollments.forEach(item => {
        const article = document.createElement("article");
        article.className = "account-request";
        const title = document.createElement("strong");
        title.textContent = item.course + (item.offering ? " — " + item.offering : "");
        const status = document.createElement("div");
        status.textContent = "وضعیت: " + item.status;
        const date = document.createElement("time");
        date.dateTime = item.created_at;
        date.textContent = new Date(item.created_at).toLocaleDateString("fa-IR");
        article.append(title, status, date);
        historyBox.append(article);
      });
    }
    loadOfferings();
  }
  async function loadNotifications() {
    const box = document.getElementById("guardianNotifications");
    if (!box) return;
    try {
      const data = await api("/api/account/notifications/");
      box.replaceChildren();
      const rows = data.results || [];
      if (!rows.length) { box.textContent = "پیامی از آموزشگاه ندارید."; return; }
      rows.forEach(item => {
        const article = document.createElement("article");
        article.className = "account-request";
        const title = document.createElement("strong");
        title.textContent = item.title;
        const body = document.createElement("p");
        body.textContent = item.body;
        const date = document.createElement("time");
        date.textContent = new Date(item.created_at).toLocaleString("fa-IR");
        article.append(title, body, date);
        box.append(article);
      });
    } catch (_) { box.textContent = "دریافت پیام‌ها ممکن نشد."; }
  }

  async function loadAccount() {
    try {
      const data = await api("/api/account/me/");
      renderAccount(data);
      await loadNotifications();
    } catch (error) {
      authView.hidden = false;
      accountView.hidden = true;
      if (error.message && !error.message.includes("وارد شوید")) showMessage(error.message, true);
    }
  }
  async function loadOfferings() {
    const select = document.getElementById("accountOffering");
    try {
      const data = await api("/api/offerings/");
      select.replaceChildren();
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "انتخاب دوره یا کلاس";
      select.append(placeholder);
      (data.results || []).forEach(item => {
        const option = document.createElement("option");
        option.value = "offering:" + item.id;
        option.textContent = item.category_title + " — " + item.title;
        select.append(option);
      });
      if (!data.results || !data.results.length) {
        const courses = await api("/api/courses/");
        (courses.results || []).forEach(item => {
          const option = document.createElement("option");
          option.value = "course:" + item.id;
          option.textContent = item.title;
          select.append(option);
        });
      }
    } catch (_) {
      select.replaceChildren(new Option("دریافت دوره‌ها ممکن نشد؛ دوباره صفحه را باز کنید.", ""));
    }
  }

  registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!registerForm.reportValidity()) return;
    const password = registerForm.elements.password.value;
    const passwordConfirm = registerForm.elements.password_confirm.value;
    if (password !== passwordConfirm) {
      showMessage("رمز عبور و تکرار آن یکسان نیستند.", true);
      registerForm.elements.password_confirm.focus();
      return;
    }
    const button = registerForm.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const payload = Object.fromEntries(new FormData(registerForm).entries());
      delete payload.password_confirm;
      payload.guardian_consent = registerForm.elements.guardian_consent.checked;
      const result = await api("/api/account/register/", { method: "POST", body: JSON.stringify(payload) });
      saveToken(result.token);
      showMessage(result.message || "حساب ساخته شد.");
      await loadAccount();
    } catch (error) { showMessage(error.message, true); }
    finally { button.disabled = false; }
  });

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;
    const button = loginForm.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const payload = Object.fromEntries(new FormData(loginForm).entries());
      const result = await api("/api/account/login/", { method: "POST", body: JSON.stringify(payload) });
      saveToken(result.token);
      loginForm.reset();
      showMessage("با موفقیت وارد شدید.");
      await loadAccount();
    } catch (error) { showMessage(error.message, true); }
    finally { button.disabled = false; }
  });

  document.getElementById("accountEnrollmentForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    submitButton.disabled = true;
    try {
      const selected = document.getElementById("accountOffering").value;
      const payload = {
        learner_first_name: document.getElementById("accountLearnerName").value.trim(),
        note: document.getElementById("accountNote").value.trim(),
        guardian_consent: document.getElementById("accountEnrollmentConsent").checked
      };
      if (selected.startsWith("offering:")) payload.offering_id = selected.split(":")[1];
      else if (selected.startsWith("course:")) payload.course_id = selected.split(":")[1];
      else throw new Error("لطفاً یک دوره را انتخاب کنید.");
      await api("/api/account/enrollments/", { method: "POST", body: JSON.stringify(payload) });
      form.reset();
      showMessage("درخواست شما ثبت شد.");
      await loadAccount();
    } catch (error) { showMessage(error.message, true); }
    finally { submitButton.disabled = false; }
  });

  document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
      await api("/api/account/logout/", { method: "POST", body: "{}" });
      saveToken("");
      accountView.hidden = true;
      authView.hidden = false;
      switchTab("login");
      showMessage("از حساب خارج شدید.");
    } catch (error) { showMessage(error.message, true); }
  });

  if (!apiBase) {
    showMessage("برای فعال‌شدن ثبت‌نام و ورود، نشانی API باید تنظیم شود.", true);
  } else {
    loadAccount();
  }
})();
