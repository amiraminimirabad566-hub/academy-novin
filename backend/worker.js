const ALLOWED_ORIGIN = "https://amiraminimirabad566-hub.github.io";
const SESSION_DAYS = 7;
const PASSWORD_ITERATIONS = 100000;

function response(data, status, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };
  if (origin === ALLOWED_ORIGIN) headers["Access-Control-Allow-Origin"] = ALLOWED_ORIGIN;
  return new Response(JSON.stringify(data), { status: status || 200, headers: headers });
}
function fail(message, status, origin) {
  return response({ ok: false, error: message }, status || 400, origin);
}
function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToBase64(new Uint8Array(digest));
}
async function passwordDigest(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: base64ToBytes(salt), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return bytesToBase64(new Uint8Array(bits));
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function normalizeDigits(value) {
  return String(value || "").replace(/[۰-۹]/g, function (d) { return String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)); })
    .replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
}
async function readBody(request) {
  const raw = await request.text();
  if (raw.length > 20000) throw new Error("حجم اطلاعات ارسالی بیش از حد مجاز است.");
  return JSON.parse(raw || "{}");
}
async function rateLimit(db, key, max, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const row = await db.prepare(
    "INSERT INTO rate_limits(bucket_key,count,window_start) VALUES(?,1,?) " +
    "ON CONFLICT(bucket_key) DO UPDATE SET " +
    "count=CASE WHEN window_start < ? THEN 1 ELSE count+1 END, " +
    "window_start=CASE WHEN window_start < ? THEN ? ELSE window_start END " +
    "RETURNING count"
  ).bind(key, now, now - windowSeconds, now - windowSeconds, now).first();
  return !!row && row.count <= max;
}
async function createSession(db, guardianId) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await db.prepare("INSERT INTO sessions(token_hash,guardian_id,expires_at,created_at) VALUES(?,?,?,?)")
    .bind(await sha256(token), guardianId, expires, new Date().toISOString()).run();
  return token;
}
async function authenticatedGuardian(request, db) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (token.length < 30 || token.length > 200) return null;
  return await db.prepare(
    "SELECT g.id,g.full_name,g.phone,g.email FROM sessions s " +
    "JOIN guardians g ON g.id=s.guardian_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(await sha256(token), new Date().toISOString()).first();
}
function accountShape(guardian) {
  return { full_name: guardian.full_name, email: guardian.email, phone: guardian.phone };
}
async function handle(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (origin && origin !== ALLOWED_ORIGIN) return fail("مبدأ درخواست مجاز نیست.", 403, origin);
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
      }
    });
  }
  if (!env.DB) return fail("پایگاه داده به سرویس متصل نیست.", 503, origin);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (request.method === "GET" && path === "/api/health") {
    return response({ status: "ok", service: "novin-academy-api" }, 200, origin);
  }
  if (request.method === "GET" && path === "/api/courses") {
    const rows = await env.DB.prepare("SELECT id,title,description FROM courses WHERE is_active=1 ORDER BY id").all();
    return response({ results: rows.results || [] }, 200, origin);
  }
  if (request.method === "GET" && path === "/api/offerings") {
    const rows = await env.DB.prepare(
      "SELECT o.id,o.course_id AS category_id,c.title AS category_title,o.title,o.description,o.duration,o.price,o.schedule,o.instructor,o.capacity " +
      "FROM offerings o JOIN courses c ON c.id=o.course_id WHERE o.is_active=1 AND c.is_active=1 ORDER BY c.id,o.id"
    ).all();
    return response({ results: rows.results || [] }, 200, origin);
  }
  if (request.method === "GET" && path === "/api/announcements") return response({ results: [] }, 200, origin);
  if (request.method === "GET" && path === "/api/gallery") return response({ results: [] }, 200, origin);

  if (request.method === "GET" && path === "/api/account/csrf") {
    return response({ ok: true, auth: "bearer" }, 200, origin);
  }

  if (request.method === "POST" && path === "/api/account/register") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!await rateLimit(env.DB, "register:" + ip, 5, 3600)) return fail("تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید.", 429, origin);
    let data;
    try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.", 400, origin); }
    const fullName = String(data.full_name || "").trim();
    const phone = normalizeDigits(data.phone).replace(/[\s()-]/g, "");
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    if (fullName.length < 2 || fullName.length > 100) return fail("نام والد یا سرپرست را درست وارد کنید.", 400, origin);
    if (!/^\+?[0-9]{8,15}$/.test(phone)) return fail("شماره تماس معتبر نیست.", 400, origin);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("نشانی ایمیل معتبر نیست.", 400, origin);
    if (password.length < 8 || password.length > 128) return fail("رمز عبور باید بین ۸ تا ۱۲۸ نویسه باشد.", 400, origin);
    if (/^(12345678|123456789|password|qwerty123|abcdefgh)$/i.test(password)) return fail("لطفاً رمز عبور قوی‌تری انتخاب کنید.", 400, origin);
    if (data.guardian_consent !== true && data.guardian_consent !== "on" && data.guardian_consent !== "true") {
      return fail("برای ساخت حساب، تأیید والد یا سرپرست لازم است.", 400, origin);
    }
    const existing = await env.DB.prepare("SELECT id FROM guardians WHERE email=? COLLATE NOCASE").bind(email).first();
    if (existing) return fail("با این ایمیل قبلاً حساب ساخته شده است. وارد شوید.", 409, origin);
    const salt = bytesToBase64(crypto.getRandomValues(new Uint8Array(16)));
    const digest = await passwordDigest(password, salt);
    const now = new Date().toISOString();
    let inserted;
    try {
      inserted = await env.DB.prepare(
        "INSERT INTO guardians(full_name,phone,email,password_salt,password_hash,guardian_consent_at,created_at) VALUES(?,?,?,?,?,?,?)"
      ).bind(fullName, phone, email, salt, digest, now, now).run();
    } catch (_) {
      return fail("ساخت حساب انجام نشد. اگر قبلاً حساب دارید وارد شوید.", 409, origin);
    }
    const guardianId = inserted.meta.last_row_id;
    const token = await createSession(env.DB, guardianId);
    return response({ ok: true, message: "حساب والد یا سرپرست ساخته شد.", token: token,
      account: { full_name: fullName, email: email, phone: phone } }, 201, origin);
  }

  if (request.method === "POST" && path === "/api/account/login") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!await rateLimit(env.DB, "login:" + ip, 10, 3600)) return fail("تعداد تلاش‌های ورود زیاد است. کمی بعد دوباره تلاش کنید.", 429, origin);
    let data;
    try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.", 400, origin); }
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    const guardian = await env.DB.prepare("SELECT * FROM guardians WHERE email=? COLLATE NOCASE").bind(email).first();
    if (!guardian) return fail("ایمیل یا رمز عبور درست نیست.", 401, origin);
    const digest = await passwordDigest(password, guardian.password_salt);
    if (!constantTimeEqual(digest, guardian.password_hash)) return fail("ایمیل یا رمز عبور درست نیست.", 401, origin);
    const token = await createSession(env.DB, guardian.id);
    return response({ ok: true, token: token, account: accountShape(guardian) }, 200, origin);
  }

  if (path.startsWith("/api/account/")) {
    const guardian = await authenticatedGuardian(request, env.DB);
    if (!guardian) return fail("برای مشاهده حساب وارد شوید.", 401, origin);

    if (request.method === "POST" && path === "/api/account/logout") {
      const token = (request.headers.get("Authorization") || "").slice(7).trim();
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(token)).run();
      return response({ ok: true }, 200, origin);
    }
    if (request.method === "GET" && path === "/api/account/me") {
      const rows = await env.DB.prepare(
        "SELECT e.id,c.title AS course,COALESCE(o.title,'') AS offering,e.status,e.created_at " +
        "FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN offerings o ON o.id=e.offering_id " +
        "WHERE e.guardian_id=? ORDER BY e.created_at DESC LIMIT 30"
      ).bind(guardian.id).all();
      const statusNames = { new: "جدید", contacted: "تماس گرفته شد", accepted: "پذیرفته شد", rejected: "بسته شد" };
      const enrollments = (rows.results || []).map(function (row) {
        return { id: row.id, course: row.course, offering: row.offering,
          status: statusNames[row.status] || row.status, created_at: row.created_at };
      });
      return response({ ok: true, account: accountShape(guardian), enrollments: enrollments }, 200, origin);
    }
    if (request.method === "POST" && path === "/api/account/enrollments") {
      if (!await rateLimit(env.DB, "enroll:" + guardian.id, 5, 3600)) return fail("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.", 429, origin);
      let data;
      try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.", 400, origin); }
      if (data.guardian_consent !== true && data.guardian_consent !== "on" && data.guardian_consent !== "true") {
        return fail("تأیید والد یا سرپرست برای ارسال درخواست لازم است.", 400, origin);
      }
      const learnerName = String(data.learner_first_name || "").trim();
      const note = String(data.note || "").trim();
      if (learnerName.length > 60 || note.length > 500) return fail("اطلاعات درخواست بیش از حد مجاز است.", 400, origin);
      let courseId = Number(data.course_id || 0);
      let offeringId = data.offering_id ? Number(data.offering_id) : null;
      if (offeringId) {
        const offering = await env.DB.prepare("SELECT id,course_id FROM offerings WHERE id=? AND is_active=1").bind(offeringId).first();
        if (!offering) return fail("کلاس انتخاب‌شده معتبر نیست.", 400, origin);
        courseId = offering.course_id;
      }
      const course = await env.DB.prepare("SELECT id FROM courses WHERE id=? AND is_active=1").bind(courseId).first();
      if (!course) return fail("لطفاً یک دوره معتبر انتخاب کنید.", 400, origin);
      const now = new Date().toISOString();
      await env.DB.prepare(
        "INSERT INTO enrollments(guardian_id,course_id,offering_id,learner_first_name,note,status,guardian_consent_at,created_at) VALUES(?,?,?,?,?,'new',?,?)"
      ).bind(guardian.id, courseId, offeringId, learnerName, note, now, now).run();
      return response({ ok: true, message: "درخواست شما ثبت شد." }, 201, origin);
    }
  }
  return fail("مسیر درخواستی پیدا نشد.", 404, origin);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      const origin = request.headers.get("Origin") || "";
      const url = new URL(request.url);
      const message = String(error && error.message ? error.message : error).slice(0, 500);
      console.error("Novin Academy API error", { path: url.pathname, method: request.method, message: message });
      if (env.DB) {
        try {
          await env.DB.prepare("INSERT INTO worker_errors(error_message,request_path,request_method,created_at) VALUES(?,?,?,?)")
            .bind(message, url.pathname.slice(0, 200), request.method, new Date().toISOString()).run();
        } catch (loggingError) {
          console.error("Could not persist Worker diagnostic", loggingError);
        }
      }
      return fail("خطای موقت سرور رخ داد. کمی بعد دوباره تلاش کنید.", 500, origin);
    }
  }
};
