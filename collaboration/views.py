import random
import string
from typing import Any, Dict

from django.http import JsonResponse, HttpRequest
from django.views.decorators.csrf import csrf_exempt

from database.json_store import JsonStore


users_store = JsonStore("users")
projects_store = JsonStore("projects")


def _json_error(message: str, status: int = 400) -> JsonResponse:
    return JsonResponse({"ok": False, "error": message}, status=status)


def _parse_body(request: HttpRequest) -> Dict[str, Any]:
    try:
        import json

        return json.loads(request.body.decode("utf-8") or "{}")
    except Exception:
        return {}


@csrf_exempt
def register(request: HttpRequest) -> JsonResponse:
    if request.method != "POST":
        return _json_error("Method not allowed", 405)

    data = _parse_body(request)
    username = (data.get("username") or "").strip()
    if not username:
        return _json_error("Username is required")

    existing = users_store.get("username", username)
    if existing:
        return _json_error("Username already exists")

    user = {"username": username}
    users_store.upsert("username", user)
    return JsonResponse({"ok": True, "user": user})


@csrf_exempt
def login(request: HttpRequest) -> JsonResponse:
    if request.method != "POST":
        return _json_error("Method not allowed", 405)

    data = _parse_body(request)
    username = (data.get("username") or "").strip()
    if not username:
        return _json_error("Username is required")

    existing = users_store.get("username", username)
    if not existing:
        # Auto-register for convenience in this prototype
        existing = {"username": username}
        users_store.upsert("username", existing)

    return JsonResponse({"ok": True, "user": existing})


def _generate_project_code(length: int = 6) -> str:
    charset = string.ascii_uppercase + string.digits
    return "".join(random.choice(charset) for _ in range(length))


@csrf_exempt
def projects(request: HttpRequest) -> JsonResponse:
    if request.method == "GET":
        return JsonResponse({"ok": True, "projects": projects_store.all()})

    if request.method == "POST":
        data = _parse_body(request)
        name = (data.get("name") or "").strip()
        owner = (data.get("owner") or "").strip()
        if not name or not owner:
            return _json_error("Name and owner are required")

        # Generate unique project code
        existing_codes = {p.get("code") for p in projects_store.all()}
        code = _generate_project_code()
        while code in existing_codes:
            code = _generate_project_code()

        project = {
            "code": code,
            "name": name,
            "owner": owner,
        }
        projects_store.upsert("code", project)
        return JsonResponse({"ok": True, "project": project}, status=201)

    return _json_error("Method not allowed", 405)


def project_detail(request: HttpRequest, project_code: str) -> JsonResponse:
    if request.method != "GET":
        return _json_error("Method not allowed", 405)

    project = projects_store.get("code", project_code)
    if not project:
        return _json_error("Project not found", 404)

    return JsonResponse({"ok": True, "project": project})

