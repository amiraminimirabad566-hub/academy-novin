import json
import re
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST
from django.views.decorators.csrf import csrf_exempt
from django.utils import timezone
from django.core.cache import cache
from django.conf import settings
from django.contrib.admin.views.decorators import staff_member_required
from django.shortcuts import render
from .models import Announcement, Course, CourseOffering, Enrollment, GalleryImage, GuardianProfile


def _origin_allowed(request):
    return request.headers.get("Origin", "") in settings.CORS_ALLOWED_ORIGINS


@staff_member_required(login_url="/admin/login/")
def manager_dashboard(request):
    context = {
        "course_count": Course.objects.count(),
        "active_course_count": Course.objects.filter(is_active=True).count(),
        "offering_count": CourseOffering.objects.count(),
        "active_offering_count": CourseOffering.objects.filter(is_active=True, category__is_active=True).count(),
        "announcement_count": Announcement.objects.count(),
        "published_announcement_count": Announcement.objects.filter(is_published=True, publish_at__lte=timezone.now()).count(),
        "enrollment_count": Enrollment.objects.count(),
        "new_enrollment_count": Enrollment.objects.filter(status="new").count(),
    }
    return render(request, "academy_core/manager_dashboard.html", context)


@require_GET
def health(request):
    return JsonResponse({"status": "ok", "service": "academy-novin"})


@require_GET
def courses(request):
    rows = Course.objects.filter(is_active=True)
    data = [{
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "image_url": request.build_absolute_uri(item.image.url) if item.image else None,
    } for item in rows]
    return JsonResponse({"results": data})


@require_GET
def offerings(request):
    rows = CourseOffering.objects.filter(is_active=True, category__is_active=True).select_related("category")
    data = [{
        "id": item.id,
        "category_id": item.category_id,
        "category_title": item.category.title,
        "title": item.title,
        "description": item.description,
        "duration": item.duration,
        "price": item.price,
        "schedule": item.schedule,
        "instructor": item.instructor,
        "capacity": item.capacity,
    } for item in rows]
    return JsonResponse({"results": data})


@require_GET
def announcements(request):
    rows = Announcement.objects.filter(is_published=True, publish_at__lte=timezone.now()).values("id", "title", "body", "publish_at")
    data = [{"id": x["id"], "title": x["title"], "body": x["body"], "publish_at": x["publish_at"].isoformat()} for x in rows]
    return JsonResponse({"results": data})


@csrf_exempt
@require_POST
def create_enrollment(request):
    if not _origin_allowed(request):
        return JsonResponse({"error": "مبدأ درخواست مجاز نیست."}, status=403)
    ip = request.META.get("REMOTE_ADDR", "unknown")
    key = "enroll-rate:" + ip
    count = cache.get(key, 0)
    if count >= 5:
        return JsonResponse({"error": "تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید."}, status=429)
    cache.set(key, count + 1, 60 * 60)
    try:
        data = json.loads(request.body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"error": "اطلاعات ارسالی معتبر نیست."}, status=400)
    if data.get("website"):
        return JsonResponse({"ok": True, "message": "درخواست ثبت شد."})
    guardian = str(data.get("guardian_name", "")).strip()
    phone = re.sub(r"[\s()-]", "", str(data.get("guardian_phone", "")))
    first_name = str(data.get("learner_first_name", "")).strip()
    note = str(data.get("note", "")).strip()
    try:
        offering_id = int(data.get("offering_id") or 0)
    except (TypeError, ValueError):
        offering_id = 0
    try:
        course_id = int(data.get("course_id") or 0)
    except (TypeError, ValueError):
        course_id = 0
    if len(guardian) < 2 or len(guardian) > 100:
        return JsonResponse({"error": "نام والد یا سرپرست را درست وارد کنید."}, status=400)
    if not re.fullmatch(r"\+?[0-9]{8,15}", phone):
        return JsonResponse({"error": "شماره تماس معتبر نیست."}, status=400)
    if not data.get("guardian_consent"):
        return JsonResponse({"error": "تأیید والد یا سرپرست الزامی است."}, status=400)
    if len(first_name) > 60 or len(note) > 500:
        return JsonResponse({"error": "طول یکی از فیلدها بیش از حد مجاز است."}, status=400)
    offering = None
    if offering_id:
        offering = CourseOffering.objects.filter(pk=offering_id, is_active=True, category__is_active=True).select_related("category").first()
        if not offering:
            return JsonResponse({"error": "کلاس انتخاب‌شده در دسترس نیست."}, status=400)
        course = offering.category
    else:
        course = Course.objects.filter(pk=course_id, is_active=True).first()
    if not course:
        return JsonResponse({"error": "لطفاً یک کلاس فعال را انتخاب کنید."}, status=400)
    Enrollment.objects.create(
        guardian_name=guardian,
        guardian_phone=phone,
        learner_first_name=first_name,
        course=course,
        offering=offering,
        note=note,
        guardian_consent=True,
    )
    return JsonResponse({"ok": True, "message": "درخواست شما ثبت شد. مسئول آکادمی برای پیگیری تماس می‌گیرد."}, status=201)


@require_GET
def gallery_images(request):
    rows = GalleryImage.objects.filter(is_published=True)
    data = [{
        "id": item.id,
        "title": item.title,
        "caption": item.caption,
        "image_url": request.build_absolute_uri(item.image.url),
    } for item in rows if item.image]
    return JsonResponse({"results": data})


@ensure_csrf_cookie
@require_GET
def account_csrf(request):
    return JsonResponse({"ok": True})


def _account_error(message, status=400):
    return JsonResponse({"ok": False, "error": message}, status=status)


@csrf_protect
@require_POST
def account_register(request):
    ip = request.META.get("REMOTE_ADDR", "unknown")
    key = "account-register:" + ip
    attempts = cache.get(key, 0)
    if attempts >= 5:
        return _account_error("تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کنید.", 429)
    cache.set(key, attempts + 1, 60 * 60)
    try:
        data = json.loads(request.body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return _account_error("اطلاعات ارسالی معتبر نیست.")
    full_name = str(data.get("full_name", "")).strip()
    phone = re.sub(r"[\s()-]", "", str(data.get("phone", "")))
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    if len(full_name) < 2 or len(full_name) > 100:
        return _account_error("نام والد یا سرپرست را درست وارد کنید.")
    if not re.fullmatch(r"\+?[0-9]{8,15}", phone):
        return _account_error("شماره تماس معتبر نیست.")
    if len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        return _account_error("نشانی ایمیل معتبر نیست.")
    if not data.get("guardian_consent"):
        return _account_error("برای ساخت حساب، تأیید والد یا سرپرست لازم است.")
    if User.objects.filter(email__iexact=email).exists() or User.objects.filter(username__iexact=email).exists():
        return _account_error("با این ایمیل قبلاً حساب ساخته شده است. وارد شوید.")
    candidate = User(username=email, email=email, first_name=full_name)
    try:
        validate_password(password, user=candidate)
    except ValidationError as exc:
        return _account_error("رمز عبور مناسب نیست: " + " ".join(exc.messages))
    try:
        with transaction.atomic():
            candidate.set_password(password)
            candidate.save()
            GuardianProfile.objects.create(user=candidate, full_name=full_name, phone=phone)
    except IntegrityError:
        return _account_error("ساخت حساب انجام نشد. اگر قبلاً حساب دارید وارد شوید.", 409)
    login(request, candidate)
    return JsonResponse({"ok": True, "message": "حساب والد یا سرپرست ساخته شد.", "account": {
        "full_name": full_name, "email": email, "phone": phone
    }}, status=201)


@csrf_protect
@require_POST
def account_login(request):
    ip = request.META.get("REMOTE_ADDR", "unknown")
    key = "account-login:" + ip
    attempts = cache.get(key, 0)
    if attempts >= 10:
        return _account_error("تعداد تلاش‌های ورود زیاد است. کمی بعد دوباره امتحان کنید.", 429)
    try:
        data = json.loads(request.body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return _account_error("اطلاعات ارسالی معتبر نیست.")
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    user = authenticate(request, username=email, password=password)
    if not user or not hasattr(user, "guardian_profile"):
        cache.set(key, attempts + 1, 60 * 60)
        return _account_error("ایمیل یا رمز عبور درست نیست.", 401)
    cache.delete(key)
    login(request, user)
    profile = user.guardian_profile
    return JsonResponse({"ok": True, "account": {
        "full_name": profile.full_name, "email": user.email, "phone": profile.phone
    }})


@csrf_protect
@require_POST
def account_logout(request):
    logout(request)
    return JsonResponse({"ok": True})


@require_GET
def account_me(request):
    if not request.user.is_authenticated or not hasattr(request.user, "guardian_profile"):
        return _account_error("برای مشاهده حساب وارد شوید.", 401)
    profile = request.user.guardian_profile
    rows = Enrollment.objects.filter(user=request.user).select_related("course", "offering")[:30]
    statuses = dict(Enrollment.STATUS_CHOICES)
    return JsonResponse({"ok": True, "account": {
        "full_name": profile.full_name, "email": request.user.email, "phone": profile.phone
    }, "enrollments": [{
        "id": row.id,
        "course": row.course.title,
        "offering": row.offering.title if row.offering else "",
        "status": statuses.get(row.status, row.status),
        "created_at": row.created_at.isoformat(),
    } for row in rows]})


@csrf_protect
@require_POST
def account_create_enrollment(request):
    if not request.user.is_authenticated or not hasattr(request.user, "guardian_profile"):
        return _account_error("ابتدا با حساب والد یا سرپرست وارد شوید.", 401)
    key = "account-enroll:" + str(request.user.pk)
    count = cache.get(key, 0)
    if count >= 5:
        return _account_error("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.", 429)
    cache.set(key, count + 1, 60 * 60)
    try:
        data = json.loads(request.body.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return _account_error("اطلاعات ارسالی معتبر نیست.")
    if not data.get("guardian_consent"):
        return _account_error("تأیید والد یا سرپرست برای ارسال درخواست الزامی است.")
    first_name = str(data.get("learner_first_name", "")).strip()
    note = str(data.get("note", "")).strip()
    if len(first_name) > 60 or len(note) > 500:
        return _account_error("طول یکی از فیلدها بیش از حد مجاز است.")
    try:
        offering_id = int(data.get("offering_id") or 0)
        course_id = int(data.get("course_id") or 0)
    except (TypeError, ValueError):
        return _account_error("دوره انتخاب‌شده معتبر نیست.")
    offering = None
    if offering_id:
        offering = CourseOffering.objects.filter(pk=offering_id, is_active=True, category__is_active=True).select_related("category").first()
        if not offering:
            return _account_error("کلاس انتخاب‌شده در دسترس نیست.")
        course = offering.category
    else:
        course = Course.objects.filter(pk=course_id, is_active=True).first()
    if not course:
        return _account_error("لطفاً یک دوره فعال انتخاب کنید.")
    profile = request.user.guardian_profile
    row = Enrollment.objects.create(
        user=request.user,
        guardian_name=profile.full_name,
        guardian_phone=profile.phone,
        learner_first_name=first_name,
        course=course,
        offering=offering,
        note=note,
        guardian_consent=True,
    )
    return JsonResponse({"ok": True, "message": "درخواست ثبت شد.", "id": row.id}, status=201)
