from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("academy_core", "0003_courseoffering_enrollment_offering"),
    ]

    operations = [
        migrations.AddField(
            model_name="course",
            name="image",
            field=models.ImageField(blank=True, upload_to="course-images/", verbose_name="تصویر دوره"),
        ),
    ]
