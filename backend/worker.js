const ALLOWED_ORIGIN = "https://amiraminimirabad566-hub.github.io";
const SESSION_DAYS = 7;
const PASSWORD_ITERATIONS = 100000;

function response(data, status, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Setup-Key",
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
async function readBody(request, maxBytes = 20000) {
  const raw = await request.text();
  if (raw.length > maxBytes) throw new Error("حجم اطلاعات ارسالی بیش از حد مجاز است.");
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

async function createAdminSession(db, adminId) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await db.prepare("INSERT INTO admin_sessions(token_hash,admin_id,expires_at,created_at) VALUES(?,?,?,?)")
    .bind(await sha256(token), adminId, expires, new Date().toISOString()).run();
  return token;
}
async function authenticatedAdmin(request, db) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (token.length < 30 || token.length > 200) return null;
  return await db.prepare(
    "SELECT a.id,a.full_name,a.email,a.role FROM admin_sessions s " +
    "JOIN admin_users a ON a.id=s.admin_id WHERE s.token_hash=? AND s.expires_at>? AND a.is_active=1"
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
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Setup-Key",
        "Access-Control-Max-Age": "86400",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Frame-Options": "DENY",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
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
      "SELECT o.id,o.course_id AS category_id,c.title AS category_title,o.title,o.description,o.duration,o.price,o.schedule,o.instructor,o.capacity," +
      "(SELECT COUNT(*) FROM enrollments e WHERE e.offering_id=o.id AND e.status='accepted') AS enrolled_count," +
      "CASE WHEN o.capacity IS NULL THEN NULL ELSE MAX(0,o.capacity-(SELECT COUNT(*) FROM enrollments e WHERE e.offering_id=o.id AND e.status='accepted')) END AS seats_remaining " +
      "FROM offerings o JOIN courses c ON c.id=o.course_id WHERE o.is_active=1 AND c.is_active=1 ORDER BY c.id,o.id"
    ).all();
    return response({ results: rows.results || [] }, 200, origin);
  }
  if (request.method === "GET" && path === "/api/instructors") {
    const rows = await env.DB.prepare("SELECT id,full_name,specialty,bio FROM instructors WHERE is_active=1 ORDER BY id DESC").all();
    return response({ results: rows.results || [] }, 200, origin);
  }
  if (request.method === "GET" && path === "/api/reviews") {
    const rows = await env.DB.prepare("SELECT id,display_name,relation,course,body,rating,created_at FROM reviews WHERE is_published=1 ORDER BY created_at DESC LIMIT 30").all();
    return response({ results: rows.results || [] }, 200, origin);
  }
  if (request.method === "POST" && path === "/api/reviews") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!await rateLimit(env.DB, "review:" + ip, 3, 3600)) return fail("تعداد ارسال نظر زیاد است. کمی بعد دوباره تلاش کنید.",429,origin);
    let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.",400,origin); }
    const displayName=String(d.display_name||"").trim().slice(0,60);
    const relation=String(d.relation||"هنرجو").trim().slice(0,30);
    const course=String(d.course||"").trim().slice(0,80);
    const body=String(d.body||"").trim().slice(0,1000);
    const rating=Number(d.rating||5);
    if(displayName.length<2||body.length<10||!Number.isInteger(rating)||rating<1||rating>5) return fail("نام نمایشی، متن نظر و امتیاز را درست وارد کنید.",400,origin);
    if(d.guardian_consent!==true&&d.guardian_consent!=="true"&&d.guardian_consent!=="on") return fail("تأیید والد یا سرپرست برای ارسال نظر لازم است.",400,origin);
    const now=new Date().toISOString();
    const ins=await env.DB.prepare("INSERT INTO reviews(display_name,relation,course,body,rating,is_published,created_at,updated_at) VALUES(?,?,?,?,?,0,?,?)").bind(displayName,relation,course,body,rating,now,now).run();
    return response({ok:true,id:ins.meta.last_row_id,message:"نظر شما پس از بررسی مدیر آکادمی منتشر خواهد شد."},200,origin);
  }
  if (request.method === "POST" && path === "/api/contact-inquiry") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!await rateLimit(env.DB, "inquiry:" + ip, 5, 3600)) return fail("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.",429,origin);
    let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.",400,origin); }
    const contactName=String(d.contact_name||"").trim().slice(0,100);
    const phone=normalizeDigits(d.phone).replace(/[\s()-]/g,"").slice(0,20);
    const course=String(d.course||"").trim().slice(0,80);
    const message=String(d.message||"").trim().slice(0,1000);
    if(contactName.length<2||!/^\+?[0-9]{8,15}$/.test(phone)||message.length<5) return fail("نام، شماره تماس و متن درخواست را درست وارد کنید.",400,origin);
    if(d.guardian_consent!==true&&d.guardian_consent!=="true"&&d.guardian_consent!=="on") return fail("تأیید والد یا سرپرست برای ارسال درخواست لازم است.",400,origin);
    const now=new Date().toISOString();
    const ins=await env.DB.prepare("INSERT INTO contact_inquiries(contact_name,phone,course,message,status,created_at,updated_at) VALUES(?,?,?,?, 'new',?,?)").bind(contactName,phone,course,message,now,now).run();
    return response({ok:true,id:ins.meta.last_row_id,message:"درخواست شما ثبت شد. مسئولان آکادمی برای پیگیری با شما تماس می‌گیرند."},200,origin);
  }
  if (request.method === "GET" && path === "/api/announcements") {
    const rows=await env.DB.prepare("SELECT id,title,body,created_at FROM announcements WHERE is_published=1 ORDER BY created_at DESC LIMIT 50").all();
    return response({results:rows.results||[]},200,origin);
  }
  if (request.method === "GET" && path === "/api/gallery") {
    const rows=await env.DB.prepare("SELECT id,title,description,image_url,sort_order FROM gallery_items WHERE is_published=1 ORDER BY sort_order,id DESC LIMIT 100").all();
    return response({results:rows.results||[]},200,origin);
  }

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
    if (request.method === "GET" && path === "/api/account/notifications") {
      const rows=await env.DB.prepare("SELECT id,title,body,is_read,created_at FROM guardian_notifications WHERE guardian_id=? ORDER BY created_at DESC LIMIT 100").bind(guardian.id).all();
      return response({ok:true,results:rows.results||[]},200,origin);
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
      if (learnerName) {
        const exists=await env.DB.prepare("SELECT id FROM students WHERE guardian_id=? AND full_name=? LIMIT 1").bind(guardian.id,learnerName).first();
        if (!exists) await env.DB.prepare("INSERT INTO students(guardian_id,full_name,phone,email,created_at,updated_at) VALUES(?,?,?,?,?,?)")
          .bind(guardian.id,learnerName,guardian.phone,guardian.email,now,now).run();
      }
      return response({ ok: true, message: "درخواست شما ثبت شد." }, 201, origin);
    }
  }

  if (request.method === "POST" && path === "/api/admin/setup") {
    if (!env.ADMIN_SETUP_KEY) return fail("راه‌اندازی اولیه مدیران هنوز توسط مسئول سامانه فعال نشده است.", 503, origin);
    const supplied = request.headers.get("X-Admin-Setup-Key") || "";
    if (!constantTimeEqual(supplied, env.ADMIN_SETUP_KEY)) return fail("کلید راه‌اندازی معتبر نیست.", 403, origin);
    const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM admin_users").first();
    if (count && count.total > 0) return fail("راه‌اندازی اولیه قبلاً انجام شده است.", 409, origin);
    let data;
    try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.", 400, origin); }
    const manager = data.manager || {};
    const name = String(manager.full_name || "").trim();
    const email = String(manager.email || "").trim().toLowerCase();
    const password = String(manager.password || "");
    if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return fail("نام یا ایمیل مدیر معتبر نیست.", 400, origin);
    if (password.length < 12 || password.length > 128) return fail("رمز مدیر باید دست‌کم ۱۲ نویسه باشد.", 400, origin);
    const now = new Date().toISOString();
    const salt = bytesToBase64(crypto.getRandomValues(new Uint8Array(16)));
    const digest = await passwordDigest(password, salt);
    await env.DB.prepare("INSERT INTO admin_users(full_name,email,password_salt,password_hash,role,is_active,created_at) VALUES(?,?,?,?, 'manager',1,?)")
      .bind(name, email, salt, digest, now).run();
    return response({ok:true,message:"حساب مشترک مدیر با موفقیت ساخته شد. هر سه مدیر می‌توانند با همین ایمیل و رمز وارد شوند."},201,origin);
  }

  if (request.method === "POST" && path === "/api/admin/login") {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!await rateLimit(env.DB, "admin-login:" + ip, 8, 3600)) return fail("تعداد تلاش‌های ورود مدیران زیاد است. کمی بعد دوباره تلاش کنید.",429,origin);
    let data;
    try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.",400,origin); }
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    const admin = await env.DB.prepare("SELECT * FROM admin_users WHERE email=? COLLATE NOCASE AND is_active=1").bind(email).first();
    if (!admin) return fail("ایمیل یا رمز عبور مدیر درست نیست.",401,origin);
    const digest = await passwordDigest(password,admin.password_salt);
    if (!constantTimeEqual(digest,admin.password_hash)) return fail("ایمیل یا رمز عبور مدیر درست نیست.",401,origin);
    const token = await createAdminSession(env.DB,admin.id);
    await env.DB.prepare("UPDATE admin_users SET last_login_at=? WHERE id=?").bind(new Date().toISOString(),admin.id).run();
    return response({ok:true,token,admin:{id:admin.id,full_name:admin.full_name,email:admin.email,role:admin.role}},200,origin);
  }

  if (path.startsWith("/api/admin/")) {
    const admin = await authenticatedAdmin(request,env.DB);
    if (!admin) return fail("برای ورود به پنل مدیریت، ابتدا وارد شوید.",401,origin);

    const role = admin.role || "manager";
    const roleRules = {
      superadmin: ["*"],
      manager: ["students","courses","classes","instructors","attendance","payments","announcements","gallery","messages","reports","audit","reviews"],
      academic: ["students","courses","classes","instructors","attendance","reports"],
      finance: ["payments","reports","students"],
      content: ["announcements","gallery","messages","reviews"]
    };
    const canManage = (area) => (roleRules[role] || []).includes("*") || (roleRules[role] || []).includes(area);
    const entityConfig = {
      students: {table:"students",area:"students",fields:["guardian_id","full_name","phone","email","notes","is_active"],required:["full_name"]},
      courses: {table:"courses",area:"courses",fields:["title","description","is_active"],required:["title"]},
      classes: {table:"offerings",area:"classes",fields:["course_id","title","description","duration","price","schedule","instructor","capacity","is_active"],required:["course_id","title"]},
      instructors: {table:"instructors",area:"instructors",fields:["full_name","phone","email","specialty","bio","is_active"],required:["full_name"]},
      announcements: {table:"announcements",area:"announcements",fields:["title","body","is_published"],required:["title","body"]},
      gallery: {table:"gallery_items",area:"gallery",fields:["title","description","image_url","sort_order","is_published"],required:["title","image_url"]},
      reviews: {table:"reviews",area:"reviews",fields:["display_name","relation","course","body","rating","is_published"],required:["display_name","body"]}
    };
    if (request.method === "GET" && path === "/api/admin/data") {
      const entity = url.searchParams.get("entity") || "";
      if (entity === "admins" && role !== "superadmin") return fail("فقط مدیر ارشد به مدیریت حساب‌ها دسترسی دارد.",403,origin);
      const area = entity === "admins" ? "admins" : entity === "audit" ? "audit" : (entity === "messages" || entity === "inquiries") ? "messages" : entity === "reviews" ? "reviews" : (entity === "guardians" || entity === "enrollments") ? "students" : entity;
      if (entity === "guardians" ? !(canManage("students") || canManage("payments") || canManage("messages")) : (!canManage(area) && !(entity === "audit" && role === "superadmin"))) return fail("سطح دسترسی شما برای این بخش کافی نیست.",403,origin);
      let rows;
      if (entity === "students") rows = await env.DB.prepare("SELECT s.*,g.full_name AS guardian_name,g.phone AS guardian_phone FROM students s LEFT JOIN guardians g ON g.id=s.guardian_id ORDER BY s.created_at DESC LIMIT 500").all();
      else if (entity === "courses") rows = await env.DB.prepare("SELECT * FROM courses ORDER BY id DESC").all();
      else if (entity === "classes") rows = await env.DB.prepare("SELECT o.*,c.title AS course_title FROM offerings o JOIN courses c ON c.id=o.course_id ORDER BY o.id DESC").all();
      else if (entity === "instructors") rows = await env.DB.prepare("SELECT * FROM instructors ORDER BY id DESC").all();
      else if (entity === "attendance") rows = await env.DB.prepare("SELECT a.*,s.full_name AS student_name,o.title AS class_title FROM attendance a JOIN students s ON s.id=a.student_id JOIN offerings o ON o.id=a.offering_id ORDER BY a.attendance_date DESC,a.id DESC LIMIT 1000").all();
      else if (entity === "payments") rows = await env.DB.prepare("SELECT p.*,g.full_name AS guardian_name,g.phone AS guardian_phone FROM payments p JOIN guardians g ON g.id=p.guardian_id ORDER BY p.paid_at DESC LIMIT 1000").all();
      else if (entity === "announcements") rows = await env.DB.prepare("SELECT * FROM announcements ORDER BY created_at DESC").all();
      else if (entity === "gallery") rows = await env.DB.prepare("SELECT * FROM gallery_items ORDER BY sort_order,id DESC").all();
      else if (entity === "reviews") rows = await env.DB.prepare("SELECT * FROM reviews ORDER BY created_at DESC LIMIT 500").all();
      else if (entity === "inquiries") rows = await env.DB.prepare("SELECT id,contact_name,phone,course,message,status,created_at FROM contact_inquiries ORDER BY created_at DESC LIMIT 500").all();
      else if (entity === "admins" && role === "superadmin") rows = await env.DB.prepare("SELECT id,full_name,email,role,is_active,created_at,last_login_at FROM admin_users ORDER BY id").all();
      else if (entity === "audit" && role === "superadmin") rows = await env.DB.prepare("SELECT a.*,u.full_name AS admin_name FROM admin_audit a LEFT JOIN admin_users u ON u.id=a.admin_id ORDER BY a.created_at DESC LIMIT 500").all();
      else if (entity === "messages") rows = await env.DB.prepare("SELECT n.*,g.full_name AS guardian_name,g.phone FROM guardian_notifications n JOIN guardians g ON g.id=n.guardian_id ORDER BY n.created_at DESC LIMIT 500").all();
      else if (entity === "guardians") rows = await env.DB.prepare("SELECT id,full_name,phone,email FROM guardians ORDER BY full_name LIMIT 1000").all();
      else if (entity === "enrollments") rows = await env.DB.prepare("SELECT e.id,e.guardian_id,e.learner_first_name,e.status,c.title AS course,COALESCE(o.title,'') AS offering FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN offerings o ON o.id=e.offering_id ORDER BY e.created_at DESC LIMIT 1000").all();
      else return fail("بخش درخواستی معتبر نیست.",400,origin);
      return response({ok:true,results:rows.results||[]},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/save") {
      let data; try { data = await readBody(request,1200000); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.",400,origin); }
      const entity=String(data.entity||""); const cfg=entityConfig[entity];
      if (!cfg || !canManage(cfg.area)) return fail("سطح دسترسی یا بخش انتخاب‌شده معتبر نیست.",403,origin);
      const values=data.values||{}; const fields=cfg.fields.filter(k=>Object.prototype.hasOwnProperty.call(values,k));
      if (!fields.length) return fail("اطلاعاتی برای ذخیره ارسال نشده است.",400,origin);
      for (const field of cfg.required) if (!String(values[field]??"").trim()) return fail("فیلدهای ضروری را تکمیل کنید.",400,origin);
      if (entity==="gallery" && String(values.image_url||"").length>950000) return fail("حجم تصویر زیاد است؛ تصویر کوچک‌تری انتخاب کنید.",400,origin);
      if (entity==="gallery" && values.image_url && !/^https:\/\/|^data:image\/(png|jpeg|webp);base64,/.test(String(values.image_url))) return fail("نشانی تصویر یا فایل تصویر معتبر نیست.",400,origin);
      const clean=fields.map(k=>{
        let v=values[k];
        if (["is_active","is_published"].includes(k)) v=(v===true||v===1||v==="1"||v==="true")?1:0;
        if (["guardian_id","course_id","capacity","sort_order","rating"].includes(k)) v=(v===""||v===null)?(k==="sort_order"?0:null):Number(v);
        if (typeof v==="string") v=v.trim();
        return v;
      });
      const now=new Date().toISOString();
      let id=Number(data.id||0);
      if (entity==="announcements" || entity==="gallery") {
        if (id>0) {
          const sql="UPDATE "+cfg.table+" SET "+fields.map(k=>k+"=?").join(",")+",updated_at=? WHERE id=?";
          await env.DB.prepare(sql).bind(...clean,now,id).run();
        } else {
          const cols=[...fields,"created_at","updated_at"]; const marks=cols.map(()=>"?").join(",");
          const ins=await env.DB.prepare("INSERT INTO "+cfg.table+"("+cols.join(",")+") VALUES("+marks+")").bind(...clean,now,now).run(); id=ins.meta.last_row_id;
        }
      } else {
        if (id>0) await env.DB.prepare("UPDATE "+cfg.table+" SET "+fields.map(k=>k+"=?").join(",")+",updated_at=? WHERE id=?").bind(...clean,now,id).run();
        else {
          const cols=[...fields,"created_at","updated_at"]; const ins=await env.DB.prepare("INSERT INTO "+cfg.table+"("+cols.join(",")+") VALUES("+cols.map(()=>"?").join(",")+")").bind(...clean,now,now).run(); id=ins.meta.last_row_id;
        }
      }
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)")
        .bind(admin.id,data.id?"update":"create",entity,id,fields.join(","),now).run();
      return response({ok:true,id,message:"اطلاعات با موفقیت ذخیره شد."},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/delete") {
      let data; try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.",400,origin); }
      const entity=String(data.entity||""); const id=Number(data.id||0); const cfg=entityConfig[entity];
      if (!cfg || !canManage(cfg.area) || !Number.isInteger(id) || id<1) return fail("درخواست حذف معتبر نیست یا دسترسی ندارید.",403,origin);
      if (entity==="courses") await env.DB.prepare("UPDATE courses SET is_active=0 WHERE id=?").bind(id).run();
      else if (entity==="classes") await env.DB.prepare("UPDATE offerings SET is_active=0 WHERE id=?").bind(id).run();
      else if (entity==="students") await env.DB.prepare("UPDATE students SET is_active=0,updated_at=? WHERE id=?").bind(new Date().toISOString(),id).run();
      else if (entity==="instructors") await env.DB.prepare("UPDATE instructors SET is_active=0,updated_at=? WHERE id=?").bind(new Date().toISOString(),id).run();
      else if (entity==="announcements") await env.DB.prepare("UPDATE announcements SET is_published=0,updated_at=? WHERE id=?").bind(new Date().toISOString(),id).run();
      else if (entity==="gallery") await env.DB.prepare("DELETE FROM gallery_items WHERE id=?").bind(id).run();
      else if (entity==="reviews") await env.DB.prepare("UPDATE reviews SET is_published=0,updated_at=? WHERE id=?").bind(new Date().toISOString(),id).run();
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)")
        .bind(admin.id,"archive_or_delete",entity,id,"",new Date().toISOString()).run();
      return response({ok:true,message:"عملیات انجام شد."},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/inquiry-status") {
      if (!canManage("messages")) return fail("دسترسی مشاهده درخواست‌ها ندارید.",403,origin);
      let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات نامعتبر است.",400,origin); }
      const id=Number(d.id), status=String(d.status||"");
      if(!Number.isInteger(id)||id<1||!["new","contacted","closed"].includes(status)) return fail("وضعیت درخواست معتبر نیست.",400,origin);
      await env.DB.prepare("UPDATE contact_inquiries SET status=?,updated_at=? WHERE id=?").bind(status,new Date().toISOString(),id).run();
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)").bind(admin.id,"status_update","contact_inquiry",id,status,new Date().toISOString()).run();
      return response({ok:true},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/attendance") {
      if (!canManage("attendance")) return fail("دسترسی ثبت حضور و غیاب ندارید.",403,origin);
      let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات نامعتبر است.",400,origin); }
      const offeringId=Number(d.offering_id), studentId=Number(d.student_id), date=String(d.attendance_date||""), status=String(d.status||"");
      if (!offeringId||!studentId||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!["present","absent","late","excused"].includes(status)) return fail("اطلاعات حضور و غیاب معتبر نیست.",400,origin);
      await env.DB.prepare("INSERT INTO attendance(offering_id,student_id,attendance_date,status,note,created_by,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(offering_id,student_id,attendance_date) DO UPDATE SET status=excluded.status,note=excluded.note,created_by=excluded.created_by")
        .bind(offeringId,studentId,date,status,String(d.note||"").slice(0,300),admin.id,new Date().toISOString()).run();
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)")
        .bind(admin.id,"attendance","student",studentId,status+" "+date,new Date().toISOString()).run();
      return response({ok:true,message:"حضور و غیاب ثبت شد."},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/payment") {
      if (!canManage("payments")) return fail("دسترسی امور مالی ندارید.",403,origin);
      let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات نامعتبر است.",400,origin); }
      const guardianId=Number(d.guardian_id), amount=Number(d.amount), paidAt=String(d.paid_at||new Date().toISOString().slice(0,10));
      if (!guardianId||!Number.isSafeInteger(amount)||amount<1||amount>1000000000000) return fail("سرپرست یا مبلغ پرداخت معتبر نیست.",400,origin);
      const enrollmentId=d.enrollment_id?Number(d.enrollment_id):null;
      if (enrollmentId) { const enrollment=await env.DB.prepare("SELECT guardian_id FROM enrollments WHERE id=?").bind(enrollmentId).first(); if(!enrollment||enrollment.guardian_id!==guardianId) return fail("درخواست ثبت‌نام با سرپرست انتخاب‌شده مطابقت ندارد.",400,origin); }
      await env.DB.prepare("INSERT INTO payments(enrollment_id,guardian_id,amount,method,reference,paid_at,note,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .bind(enrollmentId,guardianId,amount,String(d.method||"cash"),String(d.reference||"").slice(0,100),paidAt,String(d.note||"").slice(0,500),admin.id,new Date().toISOString()).run();
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,details,created_at) VALUES(?,?,?,?,?)")
        .bind(admin.id,"payment","payment","ثبت پرداخت "+amount,new Date().toISOString()).run();
      return response({ok:true,message:"پرداخت ثبت شد."},201,origin);
    }
    if (request.method === "POST" && path === "/api/admin/message") {
      if (!canManage("messages")) return fail("دسترسی ارسال پیام ندارید.",403,origin);
      let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات نامعتبر است.",400,origin); }
      const guardianId=Number(d.guardian_id), title=String(d.title||"").trim(), body=String(d.body||"").trim();
      if (!guardianId||title.length<2||title.length>120||body.length<2||body.length>2000) return fail("عنوان یا متن پیام معتبر نیست.",400,origin);
      const g=await env.DB.prepare("SELECT id FROM guardians WHERE id=?").bind(guardianId).first();
      if (!g) return fail("سرپرست پیدا نشد.",404,origin);
      await env.DB.prepare("INSERT INTO guardian_notifications(guardian_id,title,body,created_at,created_by) VALUES(?,?,?,?,?)")
        .bind(guardianId,title,body,new Date().toISOString(),admin.id).run();
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)")
        .bind(admin.id,"message","guardian",guardianId,title,new Date().toISOString()).run();
      return response({ok:true,message:"پیام در حساب کاربری سرپرست ثبت شد."},201,origin);
    }
    if (request.method === "GET" && path === "/api/admin/reports") {
      if (!canManage("reports")) return fail("دسترسی گزارش‌ها ندارید.",403,origin);
      const [enroll,paid,courses,students,debts]=await Promise.all([
        env.DB.prepare("SELECT status,COUNT(*) AS total FROM enrollments GROUP BY status").all(),
        env.DB.prepare("SELECT COALESCE(SUM(amount),0) AS total,COUNT(*) AS count FROM payments").first(),
        env.DB.prepare("SELECT c.title,COUNT(e.id) AS enrollments FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id GROUP BY c.id ORDER BY enrollments DESC").all(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM students WHERE is_active=1").first(),
        env.DB.prepare("SELECT e.id,e.learner_first_name,c.title AS course,COALESCE(o.price,'0') AS price,COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.enrollment_id=e.id),0) AS paid FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN offerings o ON o.id=e.offering_id WHERE e.status='accepted'").all()
      ]);
      const debtRows=(debts.results||[]).map(x=>{const fee=Number(normalizeDigits(x.price||"0").replace(/[^0-9.]/g,""))||0;return {...x,fee,balance:Math.max(0,fee-Number(x.paid||0))};});
      return response({ok:true,enrollments:enroll.results||[],payments:paid||{total:0,count:0},courses:courses.results||[],students:students||{total:0},debts:debtRows},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/admin-users") {
      if (role!=="superadmin") return fail("فقط مدیر ارشد می‌تواند حساب مدیران را مدیریت کند.",403,origin);
      let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات نامعتبر است.",400,origin); }
      const name=String(d.full_name||"").trim(), email=String(d.email||"").trim().toLowerCase(), password=String(d.password||""), newRole=String(d.role||"manager");
      if (name.length<2||name.length>100||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<12||password.length>128||!["manager","academic","finance","content","superadmin"].includes(newRole)) return fail("نام، ایمیل، رمز یا نقش معتبر نیست.",400,origin);
      const salt=bytesToBase64(crypto.getRandomValues(new Uint8Array(16))), digest=await passwordDigest(password,salt), now=new Date().toISOString();
      try { await env.DB.prepare("INSERT INTO admin_users(full_name,email,password_salt,password_hash,role,is_active,created_at) VALUES(?,?,?,?,?,1,?)").bind(name,email,salt,digest,newRole,now).run(); }
      catch (_) { return fail("این ایمیل قبلاً برای مدیر دیگری ثبت شده است.",409,origin); }
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,details,created_at) VALUES(?,?,?,?,?)").bind(admin.id,"admin_create","admin",email+" "+newRole,now).run();
      return response({ok:true,message:"حساب مدیر ساخته شد."},201,origin);
    }
    if (request.method === "POST" && path === "/api/admin/admin-users/status") {
      if (role!=="superadmin") return fail("فقط مدیر ارشد می‌تواند دسترسی مدیران را تغییر دهد.",403,origin);
      let d; try { d=await readBody(request); } catch (_) { return fail("اطلاعات نامعتبر است.",400,origin); }
      const id=Number(d.id), active=d.is_active?1:0, newRole=String(d.role||"manager");
      if (!id||id===admin.id||!["manager","academic","finance","content","superadmin"].includes(newRole)) return fail("تغییر حساب خودتان یا اطلاعات نامعتبر مجاز نیست.",400,origin);
      await env.DB.prepare("UPDATE admin_users SET is_active=?,role=? WHERE id=?").bind(active,newRole,id).run();
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)").bind(admin.id,"admin_update","admin",id,newRole+" active="+active,new Date().toISOString()).run();
      return response({ok:true,message:"دسترسی مدیر به‌روزرسانی شد."},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/restore") {
      if (role!=="superadmin") return fail("فقط مدیر ارشد اجازه بازیابی نسخه پشتیبان دارد.",403,origin);
      let backup; try { backup=await readBody(request,6000000); } catch (_) { return fail("فایل پشتیبان نامعتبر یا بیش از حد بزرگ است.",400,origin); }
      if (backup.format!=="novin-academy-backup" || backup.version!==1 || !backup.tables || typeof backup.tables!=="object") return fail("ساختار فایل پشتیبان با نوین آکادمی سازگار نیست.",400,origin);
      backup.tables.reviews = Array.isArray(backup.tables.reviews) ? backup.tables.reviews : [];
      backup.tables.contact_inquiries = Array.isArray(backup.tables.contact_inquiries) ? backup.tables.contact_inquiries : [];
      const defs={
        reviews:["id","display_name","relation","course","body","rating","is_published","created_at","updated_at"],
        contact_inquiries:["id","contact_name","phone","course","message","status","created_at","updated_at"],
        guardians:["id","full_name","phone","email","password_salt","password_hash","guardian_consent_at","created_at"],
        courses:["id","title","description","is_active","created_at","updated_at"],
        offerings:["id","course_id","title","description","duration","price","schedule","instructor","capacity","is_active","created_at","updated_at"],
        students:["id","guardian_id","full_name","phone","email","notes","is_active","created_at","updated_at"],
        enrollments:["id","guardian_id","course_id","offering_id","learner_first_name","note","status","guardian_consent_at","created_at"],
        instructors:["id","full_name","phone","email","specialty","bio","is_active","created_at","updated_at"],
        attendance:["id","offering_id","student_id","attendance_date","status","note","created_by","created_at"],
        payments:["id","enrollment_id","guardian_id","amount","method","reference","paid_at","note","created_by","created_at"],
        announcements:["id","title","body","is_published","created_at","updated_at"],
        gallery_items:["id","title","description","image_url","sort_order","is_published","created_at","updated_at"],
        guardian_notifications:["id","guardian_id","title","body","is_read","created_at","created_by"]
      };
      const order=["attendance","payments","guardian_notifications","enrollments","students","offerings","courses","announcements","gallery_items","instructors","reviews","contact_inquiries","guardians"];
      const insertOrder=["guardians","courses","offerings","students","enrollments","instructors","attendance","payments","announcements","gallery_items","guardian_notifications","reviews","contact_inquiries"];
      for (const name of insertOrder) if (!Array.isArray(backup.tables[name]) || backup.tables[name].length>10000) return fail("نسخه پشتیبان ناقص یا بیش از ظرفیت مجاز است.",400,origin);
      const stmts=order.map(name=>env.DB.prepare("DELETE FROM "+name));
      await env.DB.batch(stmts);
      for (const name of insertOrder) {
        const cols=defs[name];
        const rows=backup.tables[name];
        for (let i=0;i<rows.length;i+=75) {
          const batch=rows.slice(i,i+75).map(row=>{
            if (!row || typeof row!=="object") throw new Error("ردیف پشتیبان نامعتبر است.");
            const vals=cols.map(k=>row[k]===undefined?null:row[k]);
            return env.DB.prepare("INSERT INTO "+name+"("+cols.join(",")+") VALUES("+cols.map(()=>"?").join(",")+")").bind(...vals);
          });
          if (batch.length) await env.DB.batch(batch);
        }
      }
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,details,created_at) VALUES(?,?,?,?,?)").bind(admin.id,"backup_restore","database","JSON backup restored",new Date().toISOString()).run();
      return response({ok:true,message:"بازیابی نسخه پشتیبان انجام شد. برای ادامه، دوباره وارد حساب شوید."},200,origin);
    }
    if (request.method === "GET" && path === "/api/admin/backup") {
      if (role!=="superadmin") return fail("فقط مدیر ارشد اجازه تهیه نسخه پشتیبان دارد.",403,origin);
      const names=["guardians","courses","offerings","enrollments","admin_audit","announcements","gallery_items","instructors","students","attendance","payments","guardian_notifications","reviews","contact_inquiries"];
      const backup={format:"novin-academy-backup",version:1,created_at:new Date().toISOString(),tables:{}};
      for (const name of names) { const result=await env.DB.prepare("SELECT * FROM "+name).all(); backup.tables[name]=result.results||[]; }
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,details,created_at) VALUES(?,?,?,?,?)").bind(admin.id,"backup_export","database","JSON backup",new Date().toISOString()).run();
      return response(backup,200,origin);
    }

    if (request.method === "GET" && path === "/api/admin/student-history") {
      if (!canManage("students")) return fail("دسترسی مشاهده پرونده ندارید.",403,origin);
      const studentId=Number(url.searchParams.get("student_id")||0);
      const student=await env.DB.prepare("SELECT * FROM students WHERE id=?").bind(studentId).first();
      if (!student) return fail("هنرجو پیدا نشد.",404,origin);
      const [enrollments,attendance,payments]=await Promise.all([
        env.DB.prepare("SELECT e.id,e.status,e.created_at,c.title AS course,COALESCE(o.title,'') AS offering FROM enrollments e JOIN courses c ON c.id=e.course_id LEFT JOIN offerings o ON o.id=e.offering_id WHERE e.guardian_id=? AND e.learner_first_name=? ORDER BY e.created_at DESC").bind(student.guardian_id,student.full_name).all(),
        env.DB.prepare("SELECT a.attendance_date,a.status,a.note,o.title AS class_title FROM attendance a JOIN offerings o ON o.id=a.offering_id WHERE a.student_id=? ORDER BY a.attendance_date DESC LIMIT 200").bind(studentId).all(),
        env.DB.prepare("SELECT amount,method,paid_at,reference,note FROM payments WHERE guardian_id=? ORDER BY paid_at DESC LIMIT 200").bind(student.guardian_id).all()
      ]);
      return response({ok:true,student,enrollments:enrollments.results||[],attendance:attendance.results||[],payments:payments.results||[]},200,origin);
    }
    if (request.method === "GET" && path === "/api/admin/me")
      return response({ok:true,admin:{id:admin.id,full_name:admin.full_name,email:admin.email,role:admin.role}},200,origin);
    if (request.method === "POST" && path === "/api/admin/logout") {
      const token = (request.headers.get("Authorization") || "").slice(7).trim();
      await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash=?").bind(await sha256(token)).run();
      return response({ok:true},200,origin);
    }
    if (request.method === "GET" && path === "/api/admin/enrollments") {
      if (!canManage("students")) return fail("دسترسی مشاهده ثبت‌نام‌ها ندارید.",403,origin);
      const rows = await env.DB.prepare(
        "SELECT e.id,e.learner_first_name,e.note,e.status,e.created_at,g.full_name AS guardian_name,g.phone,g.email,c.title AS course,COALESCE(o.title,'') AS offering " +
        "FROM enrollments e JOIN guardians g ON g.id=e.guardian_id JOIN courses c ON c.id=e.course_id LEFT JOIN offerings o ON o.id=e.offering_id ORDER BY e.created_at DESC LIMIT 200"
      ).all();
      return response({ok:true,results:rows.results||[]},200,origin);
    }
    if (request.method === "POST" && path === "/api/admin/enrollments/status") {
      if (!canManage("students")) return fail("دسترسی تغییر وضعیت ثبت‌نام‌ها ندارید.",403,origin);
      let data;
      try { data = await readBody(request); } catch (_) { return fail("اطلاعات ارسالی معتبر نیست.",400,origin); }
      const id = Number(data.id);
      const status = String(data.status || "");
      if (!Number.isInteger(id) || id < 1 || !["new","contacted","accepted","rejected"].includes(status))
        return fail("وضعیت یا شناسه درخواست معتبر نیست.",400,origin);
      const changed = await env.DB.prepare("UPDATE enrollments SET status=? WHERE id=?").bind(status,id).run();
      if (!changed.meta || changed.meta.changes !== 1) return fail("درخواست موردنظر پیدا نشد.",404,origin);
      await env.DB.prepare("INSERT INTO admin_audit(admin_id,action,target_type,target_id,details,created_at) VALUES(?,?,?,?,?,?)")
        .bind(admin.id,"enrollment_status","enrollment",id,status,new Date().toISOString()).run();
      return response({ok:true,message:"وضعیت درخواست ذخیره شد."},200,origin);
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
