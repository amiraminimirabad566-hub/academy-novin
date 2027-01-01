import json
import re
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST
from django.views.decorators.csrf import csrf_exempt
from django.utils import timezone
from django.core.cache import cache
from django.conf import settings
from django.contrib.admin.views.decorators import staff_member_required
from django.shortcuts import render
from .models import Announcement, Course, CourseOffering, Enrollment, GalleryImage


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
