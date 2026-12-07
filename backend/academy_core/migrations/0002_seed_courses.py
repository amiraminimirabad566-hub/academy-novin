from django.db import migrations

def seed_courses(apps, schema_editor):
    Course = apps.get_model("academy_core", "Course")
    rows = [
        ("کلاس‌های تقویتی", "مرور درس‌ها و تقویت پایه‌های درسی.", 1),
        ("آموزش کامپیوتر", "آشنایی با مهارت‌های کاربردی کامپیوتر.", 2),
        ("آموزش ابتدایی زبان", "شروع یادگیری زبان از پایه.", 3),
        ("هوش مصنوعی", "آشنایی مقدماتی با هوش مصنوعی.", 4),
    ]
    for title, description, order in rows:
        Course.objects.get_or_create(title=title, defaults={"description": description, "sort_order": order})

class Migration(migrations.Migration):
    dependencies = [("academy_core", "0001_initial")]
    operations = [migrations.RunPython(seed_courses, migrations.RunPython.noop)]
