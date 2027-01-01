from django.contrib import admin
from django.urls import path
from academy_core import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("manager/", views.manager_dashboard, name="manager_dashboard"),
    path("api/courses/", views.courses, name="courses"),
    path("api/gallery/", views.gallery_images, name="gallery_images"),
    path("api/offerings/", views.offerings, name="offerings"),
    path("api/announcements/", views.announcements, name="announcements"),
    path("api/enrollments/", views.create_enrollment, name="create_enrollment"),
    path("api/account/csrf/", views.account_csrf, name="account_csrf"),
    path("api/account/register/", views.account_register, name="account_register"),
    path("api/account/login/", views.account_login, name="account_login"),
    path("api/account/logout/", views.account_logout, name="account_logout"),
    path("api/account/me/", views.account_me, name="account_me"),
    path("api/account/enrollments/", views.account_create_enrollment, name="account_create_enrollment"),
    path("api/health/", views.health, name="health"),
]
