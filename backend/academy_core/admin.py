from django.contrib import admin
from .models import Announcement, Course, Enrollment

admin.site.site_header = "پنل مدیریت آکادمی نوین"
admin.site.site_title = "مدیریت آکادمی نوین"
admin.site.index_title = "مدیریت دوره‌ها، درخواست‌ها و اطلاعیه‌ها"

@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("title", "is_active", "sort_order")
    list_editable = ("is_active", "sort_order")
    search_fields = ("title", "description")
    ordering = ("sort_order",)

@admin.register(Enrollment)
class EnrollmentAdmin(admin.ModelAdmin):
    list_display = ("guardian_name", "guardian_phone", "course", "status", "created_at")
    list_filter = ("status", "course", "created_at")
    search_fields = ("guardian_name", "guardian_phone", "learner_first_name")
    list_editable = ("status",)
    readonly_fields = ("created_at",)
    fieldsets = (
        ("اطلاعات درخواست", {"fields": ("guardian_name", "guardian_phone", "learner_first_name", "course", "note", "guardian_consent", "created_at")}),
        ("پیگیری مدیر", {"fields": ("status", "admin_note")}),
    )

@admin.register(Announcement)
class AnnouncementAdmin(admin.ModelAdmin):
    list_display = ("title", "is_published", "publish_at")
    list_filter = ("is_published", "publish_at")
    search_fields = ("title", "body")
    list_editable = ("is_published",)
