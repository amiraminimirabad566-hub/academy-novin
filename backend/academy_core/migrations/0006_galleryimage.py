from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("academy_core", "0005_alter_enrollment_course"),
    ]

    operations = [
        migrations.CreateModel(
            name="GalleryImage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=120, verbose_name="عنوان تصویر")),
                ("caption", models.CharField(blank=True, max_length=240, verbose_name="توضیح کوتاه")),
                ("image", models.ImageField(upload_to="gallery-images/", verbose_name="فایل تصویر")),
                ("is_published", models.BooleanField(default=True, verbose_name="نمایش در سایت")),
                ("sort_order", models.PositiveSmallIntegerField(default=0, verbose_name="ترتیب نمایش")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="تاریخ بارگذاری")),
            ],
            options={
                "verbose_name": "تصویر گالری",
                "verbose_name_plural": "تصاویر گالری",
                "ordering": ["sort_order", "id"],
            },
        ),
    ]
