from django.db import models
from django.utils import timezone

class Course(models.Model):
    title = models.CharField("عنوان دوره", max_length=120, unique=True)
    description = models.TextField("توضیحات", blank=True)
    is_active = models.BooleanField("فعال", default=True)
    sort_order = models.PositiveSmallIntegerField("ترتیب نمایش", default=0)
    created_at = models.DateTimeField("تاریخ ایجاد", auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]
        verbose_name = "دوره"
        verbose_name_plural = "دوره‌ها"

    def __str__(self):
        return self.title

class Enrollment(models.Model):
    STATUS_CHOICES = [
        ("new", "جدید"), ("contacted", "تماس گرفته شد"),
        ("accepted", "پذیرفته شد"), ("rejected", "بسته شد"),
    ]
    guardian_name = models.CharField("نام والد/سرپرست", max_length=100)
    guardian_phone = models.CharField("شماره تماس والد/سرپرست", max_length=20)
    learner_first_name = models.CharField("نام کوچک دانش‌آموز (اختیاری)", max_length=60, blank=True)
    course = models.ForeignKey(Course, on_delete=models.PROTECT, verbose_name="دوره درخواستی")
    note = models.CharField("توضیح کوتاه", max_length=500, blank=True)
    guardian_consent = models.BooleanField("تأیید سرپرست", default=False)
    status = models.CharField("وضعیت درخواست", max_length=12, choices=STATUS_CHOICES, default="new")
    admin_note = models.TextField("یادداشت داخلی مدیر", blank=True)
    created_at = models.DateTimeField("زمان ثبت", default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "درخواست ثبت‌نام"
        verbose_name_plural = "درخواست‌های ثبت‌نام"

    def __str__(self):
        return f"{self.guardian_name} - {self.course}"

class Announcement(models.Model):
    title = models.CharField("عنوان اطلاعیه", max_length=160)
    body = models.TextField("متن اطلاعیه")
    is_published = models.BooleanField("منتشر شود", default=False)
    publish_at = models.DateTimeField("زمان انتشار", default=timezone.now)
    created_at = models.DateTimeField("تاریخ ایجاد", auto_now_add=True)

    class Meta:
        ordering = ["-publish_at"]
        verbose_name = "اطلاعیه"
        verbose_name_plural = "اطلاعیه‌ها"

    def __str__(self):
        return self.title
