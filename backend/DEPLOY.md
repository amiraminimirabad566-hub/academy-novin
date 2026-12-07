# راه‌اندازی backend روی Render

این سرویس باید جدا از GitHub Pages اجرا شود؛ GitHub Pages فقط فایل‌های استاتیک را میزبانی می‌کند.

## تنظیم سرویس
- Repository: مخزن academy-novin
- Root Directory: backend
- Runtime: Python
- Build Command:
  `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
- Start Command:
  `gunicorn academy_config.wsgi:application --bind 0.0.0.0:$PORT`

## متغیرهای محیطی
- `SECRET_KEY`: مقدار تصادفی طولانی و محرمانه؛ آن را در GitHub یا فایل عمومی قرار ندهید.
- `DEBUG`: مقدار `False`
- `DATABASE_URL`: آدرس داخلی PostgreSQL پایدار
- `ALLOWED_HOSTS`: دامنه backend مانند `academy-novin-api.onrender.com`
- `CORS_ALLOWED_ORIGINS`: `https://amiraminimirabad566-hub.github.io`
- `CSRF_TRUSTED_ORIGINS`: `https://amiraminimirabad566-hub.github.io`

برای `DATABASE_URL` باید PostgreSQL پایدار و دارای نسخه پشتیبان انتخاب شود. دیتابیس آزمایشی منقضی‌شونده یا SQLite روی دیسک موقت برای اطلاعات واقعی دانش‌آموزان مناسب نیست.

## ساخت مدیران
پس از deploy، در Shell سرویس اجرا کنید:
```bash
python manage.py createsuperuser
```
برای هر مدیر حساب جدا بسازید. مدیران دیگر را از بخش Users پنل ادمین اضافه کنید و فقط مجوزهای لازم را بدهید.

## اتصال سایت
پس از اینکه سرویس backend آماده و آدرس HTTPS آن فعال شد، مقدار `window.ACADEMY_API_URL` در فایل `config.js` را به آدرس واقعی backend تغییر دهید. سپس push کنید تا GitHub Pages به‌روزرسانی شود.

## قبل از فعال‌سازی برای دانش‌آموزان
1. سیاست حریم خصوصی را با مسئول آکادمی بازبینی و اطلاعات تماس درخواست حذف را اضافه کنید.
2. تست ثبت، مشاهده، تغییر وضعیت و حذف درخواست را با داده آزمایشی انجام دهید.
3. پشتیبان‌گیری و محدودیت دسترسی مدیران را بررسی کنید.
4. رضایت والد/سرپرست را حفظ کنید و اطلاعات غیرضروری جمع‌آوری نکنید.
