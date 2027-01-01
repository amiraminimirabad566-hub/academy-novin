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
    path("api/health/", views.health, name="health"),
]
