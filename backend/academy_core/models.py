from django.conf import settings
from django.db import models
from django.utils import timezone


class Course(models.Model):
    title = models.CharField("عنوان دوره", max_length=120, unique=True)
    description = models.TextField("توضیحات", blank=True)
    image = models.ImageField("تصویر دوره", upload_to="course-images/", blank=True)
    is_active = models.BooleanField("فعال", default=True)
    sort_order = models.PositiveSmallIntegerField("ترتیب نمایش", default=0)
    created_at = models.DateTimeField("تاریخ ایجاد", auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]
        verbose_name = "دوره"
        verbose_name_plural = "دوره‌ها"

    def __str__(self):
        return self.title


class CourseOffering(models.Model):
    category = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="offerings", verbose_name="حوزه آموزشی")
    title = models.CharField("عنوان کلاس", max_length=140)
    description = models.TextField("توضیحات", blank=True)
    duration = models.CharField("مدت دوره", max_length=80, blank=True)
    price = models.CharField("هزینه دوره", max_length=80, blank=True)
    schedule = models.CharField("زمان برگزاری", max_length=160, blank=True)
    instructor = models.CharField("نام مدرس", max_length=100, blank=True)
    capacity = models.PositiveSmallIntegerField("ظرفیت کلاس", null=True, blank=True)
    is_active = models.BooleanField("نمایش در سایت", default=True)
    sort_order = models.PositiveSmallIntegerField("ترتیب نمایش", default=0)
    created_at = models.DateTimeField("تاریخ ایجاد", auto_now_add=True)

    class Meta:
        ordering = ["category__sort_order", "sort_order", "id"]
        verbose_name = "کلاس / دوره آموزشی"
        verbose_name_plural = "کلاس‌ها و دوره‌های آموزشی"

    def __str__(self):
        return self.category.title + " — " + self.title


class GuardianProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="guardian_profile")
    full_name = models.CharField("نام والد یا سرپرست", max_length=100)
    phone = models.CharField("شماره تماس والد یا سرپرست", max_length=20)
    created_at = models.DateTimeField("تاریخ ایجاد حساب", auto_now_add=True)

    class Meta:
        verbose_name = "حساب والد یا سرپرست"
        verbose_name_plural = "حساب‌های والد و سرپرست"

    def __str__(self):
        return self.full_name


class Enrollment(models.Model):
    STATUS_CHOICES = [
        ("new", "جدید"), ("contacted", "تماس گرفته شد"),
        ("accepted", "پذیرفته شد"), ("rejected", "بسته شد"),
    ]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="academy_enrollments", verbose_name="حساب والد/سرپرست")
    guardian_name = models.CharField("نام والد/سرپرست", max_length=100)
    guardian_phone = models.CharField("شماره تماس والد/سرپرست", max_length=20)
    learner_first_name = models.CharField("نام کوچک دانش‌آموز (اختیاری)", max_length=60, blank=True)
    course = models.ForeignKey(Course, on_delete=models.PROTECT, verbose_name="حوزه آموزشی")
    offering = models.ForeignKey(CourseOffering, on_delete=models.SET_NULL, null=True, blank=True, verbose_name="کلاس انتخاب‌شده")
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


class GalleryImage(models.Model):
    title = models.CharField("عنوان تصویر", max_length=120)
    caption = models.CharField("توضیح کوتاه", max_length=240, blank=True)
    image = models.ImageField("فایل تصویر", upload_to="gallery-images/")
    is_published = models.BooleanField("نمایش در سایت", default=True)
    sort_order = models.PositiveSmallIntegerField("ترتیب نمایش", default=0)
    created_at = models.DateTimeField("تاریخ بارگذاری", auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]
        verbose_name = "تصویر گالری"
        verbose_name_plural = "تصاویر گالری"

    def __str__(self):
        return self.title
