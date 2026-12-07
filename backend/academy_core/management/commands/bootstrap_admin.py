import os
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

class Command(BaseCommand):
    help = "Create the first academy administrator from private environment variables."

    def handle(self, *args, **options):
        username = os.environ.get("ADMIN_USERNAME", "").strip()
        email = os.environ.get("ADMIN_EMAIL", "").strip()
        password = os.environ.get("ADMIN_PASSWORD", "")

        if not username or not email or not password:
            self.stdout.write("Admin bootstrap skipped: set ADMIN_USERNAME, ADMIN_EMAIL and ADMIN_PASSWORD privately to create the first administrator.")
            return

        User = get_user_model()
        if User.objects.filter(username=username).exists():
            self.stdout.write("Administrator already exists; no account was changed.")
            return

        if len(password) < 12:
            raise CommandError("ADMIN_PASSWORD must contain at least 12 characters.")

        User.objects.create_superuser(username=username, email=email, password=password)
        self.stdout.write(self.style.SUCCESS("Initial academy administrator created. Remove ADMIN_PASSWORD from the service environment after successful deployment."))
