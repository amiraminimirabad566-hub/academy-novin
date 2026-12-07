import json
import re
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST
from django.views.decorators.csrf import csrf_exempt
from django.utils import timezone
from django.core.cache import cache
from .models import Announcement, Course, Enrollment

def _origin_allowed(request):
    origin = request.headers.get("Origin", "")
    allowed = request.headers.get("HTTP_ORIGIN", "")
    from django.conf import settings
    return origin in settings.CORS_ALLOWED_ORIGINS

@require_GET
def health(request):
    return JsonResponse({"status": "ok", "service": "academy-novin"})

@require_GET
def courses(request):
    rows = Course.objects.filter(is_active=True).values("id", "title", "description")
    return JsonResponse({"results": list(rows)})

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
    key = f"enroll-rate:{ip}"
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
        course_id = int(data.get("course_id"))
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
    course = Course.objects.filter(pk=course_id, is_active=True).first()
    if not course:
        return JsonResponse({"error": "دوره انتخاب‌شده در دسترس نیست."}, status=400)
    Enrollment.objects.create(
        guardian_name=guardian, guardian_phone=phone,
        learner_first_name=first_name, course=course,
        note=note, guardian_consent=True,
    )
    return JsonResponse({"ok": True, "message": "درخواست شما ثبت شد. مسئول آکادمی برای پیگیری تماس می‌گیرد."}, status=201)
