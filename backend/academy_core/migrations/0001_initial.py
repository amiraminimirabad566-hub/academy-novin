import django.utils.timezone
from django.db import migrations, models
import django.db.models.deletion

class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        migrations.CreateModel(
            name="Course",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=120, unique=True, verbose_name="عنوان دوره")),
                ("description", models.TextField(blank=True, verbose_name="توضیحات")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("sort_order", models.PositiveSmallIntegerField(default=0, verbose_name="ترتیب نمایش")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")),
            ],
            options={"verbose_name": "دوره", "verbose_name_plural": "دوره‌ها", "ordering": ["sort_order", "id"]},
        ),
        migrations.CreateModel(
            name="Announcement",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=160, verbose_name="عنوان اطلاعیه")),
                ("body", models.TextField(verbose_name="متن اطلاعیه")),
                ("is_published", models.BooleanField(default=False, verbose_name="منتشر شود")),
                ("publish_at", models.DateTimeField(default=django.utils.timezone.now, verbose_name="زمان انتشار")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")),
            ],
            options={"verbose_name": "اطلاعیه", "verbose_name_plural": "اطلاعیه‌ها", "ordering": ["-publish_at"]},
        ),
        migrations.CreateModel(
            name="Enrollment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("guardian_name", models.CharField(max_length=100, verbose_name="نام والد/سرپرست")),
                ("guardian_phone", models.CharField(max_length=20, verbose_name="شماره تماس والد/سرپرست")),
                ("learner_first_name", models.CharField(blank=True, max_length=60, verbose_name="نام کوچک دانش‌آموز (اختیاری)")),
                ("note", models.CharField(blank=True, max_length=500, verbose_name="توضیح کوتاه")),
                ("guardian_consent", models.BooleanField(default=False, verbose_name="تأیید سرپرست")),
                ("status", models.CharField(choices=[("new", "جدید"), ("contacted", "تماس گرفته شد"), ("accepted", "پذیرفته شد"), ("rejected", "بسته شد")], default="new", max_length=12, verbose_name="وضعیت درخواست")),
                ("admin_note", models.TextField(blank=True, verbose_name="یادداشت داخلی مدیر")),
                ("created_at", models.DateTimeField(default=django.utils.timezone.now, verbose_name="زمان ثبت")),
                ("course", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="academy_core.course", verbose_name="دوره درخواستی")),
            ],
            options={"verbose_name": "درخواست ثبت‌نام", "verbose_name_plural": "درخواست‌های ثبت‌نام", "ordering": ["-created_at"]},
        ),
    ]
