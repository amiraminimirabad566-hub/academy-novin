from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("academy_core", "0006_galleryimage"),
    ]

    operations = [
        migrations.CreateModel(
            name="GuardianProfile",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("full_name", models.CharField(max_length=100, verbose_name="نام والد یا سرپرست")),
                ("phone", models.CharField(max_length=20, verbose_name="شماره تماس والد یا سرپرست")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد حساب")),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="guardian_profile", to=settings.AUTH_USER_MODEL)),
            ],
            options={"verbose_name": "حساب والد یا سرپرست", "verbose_name_plural": "حساب‌های والد و سرپرست"},
        ),
        migrations.AddField(
            model_name="enrollment",
            name="user",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="academy_enrollments", to=settings.AUTH_USER_MODEL, verbose_name="حساب والد/سرپرست"),
        ),
    ]
