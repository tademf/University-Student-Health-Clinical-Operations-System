import os
import requests
from django.core.management.base import BaseCommand
from clinic.models import Student


def first(d, *keys, default=None):
    for k in keys:
        v = d.get(k)
        if v not in (None, ""):
            return v
    return default


class Command(BaseCommand):
    help = "Sync STUDENT users from Smart Campus into CareSync's Student table"

    def add_arguments(self, parser):
        parser.add_argument("--api", default=os.environ.get("SMART_CAMPUS_API", "https://unifed-smart-campus-2.onrender.com/api"))
        parser.add_argument("--endpoint", default="/users/")
        parser.add_argument("--token", default=os.environ.get("SMART_CAMPUS_TOKEN", ""))
        parser.add_argument("--username", default=os.environ.get("SMART_CAMPUS_USERNAME", ""))
        parser.add_argument("--password", default=os.environ.get("SMART_CAMPUS_PASSWORD", ""))
        parser.add_argument("--dry-run", action="store_true")

    def _get_token(self, api, opts):
        if opts["token"]:
            return opts["token"]
        if opts["username"] and opts["password"]:
            for path, body in (
                ("/auth/login/", {"username": opts["username"], "password": opts["password"]}),
                ("/token/", {"username": opts["username"], "password": opts["password"]}),
            ):
                try:
                    r = requests.post(api + path, json=body, timeout=60)
                    if r.ok:
                        data = r.json()
                        tok = data.get("access") or data.get("token") or (data.get("data") or {}).get("access")
                        if tok:
                            return tok
                except Exception:
                    continue
        return ""

    def handle(self, *args, **opts):
        api = opts["api"].rstrip("/")
        token = self._get_token(api, opts)
        if not token:
            self.stderr.write("No token. Pass --token <access_token> or --username/--password.")
            return

        headers = {"Authorization": f"Bearer {token}"}
        users = []
        next_url = api + opts["endpoint"]
        while next_url:
            r = requests.get(next_url, headers=headers, timeout=60)
            r.raise_for_status()
            data = r.json()
            if isinstance(data, dict) and "results" in data:
                users.extend(data["results"])
                next_url = data.get("next")
            else:
                users.extend(data if isinstance(data, list) else [])
                next_url = None

        created = updated = skipped = 0
        for u in users:
            role = str(first(u, "role", default="")).upper()
            sid = first(u, "student_id", "studentId")
            if role != "STUDENT" or not sid:
                skipped += 1
                continue
            if not u.get("is_active", True):
                skipped += 1
                continue

            fields = {
                "fullName": first(u, "fullName", "full_name", "name", "username", default=str(sid)),
                "fullNameAmharic": first(u, "fullNameAmharic", "full_name_amharic", default="") or "",
                "gender": str(first(u, "gender", default="M"))[:1].upper() or "M",
                "age": int(first(u, "age", default=20) or 20),
                "department": first(u, "department", "department_name", default="") or "",
                "yearOfStudy": int(first(u, "academic_year", "academicYear", "year_of_study", "yearOfStudy", default=1) or 1),
                "dormBlock": first(u, "dormBlock", "dorm_block", "dorm", default="") or "",
                "phone": first(u, "phone", "phone_number", default="") or "",
                "emergencyContact": first(u, "emergencyContact", "emergency_contact", default="") or "",
                "bloodGroup": first(u, "bloodGroup", "blood_group", default="O+") or "O+",
            }

            if opts["dry_run"]:
                self.stdout.write(f"DRY {sid}: {fields}")
                self.stdout.write(f"RAW: {u}")
                continue

            obj = Student.objects.filter(studentId=str(sid)).first()
            if obj:
                for k, v in fields.items():
                    setattr(obj, k, v)
                obj.save()
                updated += 1
            else:
                Student.objects.create(id=f"sc-{sid}", studentId=str(sid), **fields)
                created += 1

        self.stdout.write(self.style.SUCCESS(f"created={created} updated={updated} skipped={skipped}"))