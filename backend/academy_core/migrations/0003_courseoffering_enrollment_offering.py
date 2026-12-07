from django.db import migrations, models
import django.db.models.deletion

class Migration(migrations.Migration):
    dependencies = [("academy_core", "0002_seed_courses")]
    operations = [
        migrations.CreateModel(
            name="CourseOffering",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=140, verbose_name="عنوان کلاس")),
                ("description", models.TextField(blank=True, verbose_name="توضیحات")),
                ("duration", models.CharField(blank=True, max_length=80, verbose_name="مدت دوره")),
                ("price", models.CharField(blank=True, max_length=80, verbose_name="هزینه دوره")),
                ("schedule", models.CharField(blank=True, max_length=160, verbose_name="زمان برگزاری")),
                ("instructor", models.CharField(blank=True, max_length=100, verbose_name="نام مدرس")),
                ("capacity", models.PositiveSmallIntegerField(blank=True, null=True, verbose_name="ظرفیت کلاس")),
                ("is_active", models.BooleanField(default=True, verbose_name="نمایش در سایت")),
                ("sort_order", models.PositiveSmallIntegerField(default=0, verbose_name="ترتیب نمایش")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ایجاد")),
                ("category", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="offerings", to="academy_core.course", verbose_name="حوزه آموزشی")),
            ],
            options={"verbose_name": "کلاس / دوره آموزشی", "verbose_name_plural": "کلاس‌ها و دوره‌های آموزشی", "ordering": ["category__sort_order", "sort_order", "id"]},
        ),
        migrations.AddField(
            model_name="enrollment",
            name="offering",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="academy_core.courseoffering", verbose_name="کلاس انتخاب‌شده"),
        ),
    ]
