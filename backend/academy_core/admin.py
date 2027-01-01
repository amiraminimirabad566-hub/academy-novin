from django import forms
from django.contrib import admin
from django.utils.html import format_html
from .models import Announcement, Course, CourseOffering, Enrollment, GalleryImage, GuardianProfile

admin.site.site_header = "پنل مدیریت آکادمی نوین"
admin.site.site_title = "مدیریت آکادمی نوین"
admin.site.index_title = "مدیریت دوره‌ها، درخواست‌ها و اطلاعیه‌ها"


class CourseAdminForm(forms.ModelForm):
    class Meta:
        model = Course
        fields = "__all__"

    def clean_image(self):
        image = self.cleaned_data.get("image")
        if image and image.size > 5 * 1024 * 1024:
            raise forms.ValidationError("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.")
        return image


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    form = CourseAdminForm
    list_display = ("title", "image_status", "is_active", "sort_order")
    list_editable = ("is_active", "sort_order")
    search_fields = ("title", "description")
    ordering = ("sort_order",)
    readonly_fields = ("image_preview",)
    fieldsets = (
        ("اطلاعات دوره", {"fields": ("title", "description", "image", "image_preview")}),
        ("نمایش در سایت", {"fields": ("is_active", "sort_order")}),
    )

    @admin.display(description="تصویر")
    def image_status(self, obj):
        return "دارای تصویر" if obj.image else "تصویر پیش‌فرض سایت"

    @admin.display(description="پیش‌نمایش تصویر")
    def image_preview(self, obj):
        if not obj or not obj.image:
            return "هنوز تصویری بارگذاری نشده است."
        return format_html(
            '<img src="{}" alt="پیش‌نمایش" style="max-width:240px;max-height:150px;object-fit:contain;border:1px solid #ddd;border-radius:8px;padding:4px">',
            obj.image.url,
        )

    def save_model(self, request, obj, form, change):
        old_image = None
        if change:
            old = Course.objects.filter(pk=obj.pk).only("image").first()
            if old and old.image and (not obj.image or old.image.name != obj.image.name):
                old_image = old.image
        super().save_model(request, obj, form, change)
        if old_image:
            old_image.delete(save=False)

    def delete_model(self, request, obj):
        old_image = obj.image
        super().delete_model(request, obj)
        if old_image:
            old_image.delete(save=False)


@admin.register(CourseOffering)
class CourseOfferingAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "duration", "price", "is_active", "sort_order")
    list_filter = ("category", "is_active")
    search_fields = ("title", "description", "instructor")
    list_editable = ("is_active", "sort_order")
    ordering = ("category__sort_order", "sort_order")
    fieldsets = (
        ("اطلاعات کلاس", {"fields": ("category", "title", "description")}),
        ("جزئیات برگزاری", {"fields": ("duration", "price", "schedule", "instructor", "capacity")}),
        ("نمایش در سایت", {"fields": ("is_active", "sort_order")}),
    )


@admin.register(GuardianProfile)
class GuardianProfileAdmin(admin.ModelAdmin):
    list_display = ("full_name", "phone", "user", "created_at")
    search_fields = ("full_name", "phone", "user__email")
    readonly_fields = ("created_at",)


@admin.register(Enrollment)
class EnrollmentAdmin(admin.ModelAdmin):
    list_display = ("guardian_name", "guardian_phone", "user", "course", "offering", "status", "created_at")
    list_filter = ("status", "course", "created_at")
    search_fields = ("guardian_name", "guardian_phone", "learner_first_name", "user__email")
    list_editable = ("status",)
    readonly_fields = ("created_at",)
    fieldsets = (
        ("اطلاعات درخواست", {"fields": ("user", "guardian_name", "guardian_phone", "learner_first_name", "course", "offering", "note", "guardian_consent", "created_at")}),
        ("پیگیری مدیر", {"fields": ("status", "admin_note")}),
    )


@admin.register(Announcement)
class AnnouncementAdmin(admin.ModelAdmin):
    list_display = ("title", "is_published", "publish_at")
    list_filter = ("is_published", "publish_at")
    search_fields = ("title", "body")
    list_editable = ("is_published",)


class GalleryImageAdminForm(forms.ModelForm):
    class Meta:
        model = GalleryImage
        fields = "__all__"

    def clean_image(self):
        image = self.cleaned_data.get("image")
        if image and image.size > 5 * 1024 * 1024:
            raise forms.ValidationError("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.")
        return image


@admin.register(GalleryImage)
class GalleryImageAdmin(admin.ModelAdmin):
    form = GalleryImageAdminForm
    list_display = ("title", "is_published", "sort_order", "created_at")
    list_editable = ("is_published", "sort_order")
    search_fields = ("title", "caption")
    readonly_fields = ("image_preview", "created_at")
    fieldsets = (
        ("اطلاعات تصویر", {"fields": ("title", "caption", "image", "image_preview")}),
        ("انتشار", {"fields": ("is_published", "sort_order", "created_at")}),
    )

    @admin.display(description="پیش‌نمایش تصویر")
    def image_preview(self, obj):
        if not obj or not obj.image:
            return "هنوز تصویری بارگذاری نشده است."
        return format_html(
            '<img src="{}" alt="پیش‌نمایش" style="max-width:260px;max-height:170px;object-fit:contain;border:1px solid #ddd;border-radius:8px;padding:4px">',
            obj.image.url,
        )

    def save_model(self, request, obj, form, change):
        old_image = None
        if change:
            old = GalleryImage.objects.filter(pk=obj.pk).only("image").first()
            if old and old.image and (not obj.image or old.image.name != obj.image.name):
                old_image = old.image
        super().save_model(request, obj, form, change)
        if old_image:
            old_image.delete(save=False)

    def delete_model(self, request, obj):
        old_image = obj.image
        super().delete_model(request, obj)
        if old_image:
            old_image.delete(save=False)
