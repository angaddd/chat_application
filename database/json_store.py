import json
from pathlib import Path
from typing import Any, Dict, List

from django.conf import settings


class JsonStore:
    """
    Minimal JSON-backed storage helper.

    Each "collection" is a single JSON file under the JSON_DB_DIR.
    The file always contains a top-level list.
    """

    def __init__(self, name: str):
        self.path = Path(settings.JSON_DB_DIR) / f"{name}.json"
        if not self.path.exists():
            self._write([])

    def _read(self) -> List[Dict[str, Any]]:
        try:
            with self.path.open("r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    return data
        except FileNotFoundError:
            pass
        return []

    def _write(self, data: List[Dict[str, Any]]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def all(self) -> List[Dict[str, Any]]:
        return self._read()

    def save_all(self, items: List[Dict[str, Any]]) -> None:
        self._write(items)

    def upsert(self, match_key: str, obj: Dict[str, Any]) -> Dict[str, Any]:
        items = self._read()
        found = False
        for idx, existing in enumerate(items):
            if existing.get(match_key) == obj.get(match_key):
                items[idx] = {**existing, **obj}
                found = True
                break
        if not found:
            items.append(obj)
        self._write(items)
        return obj

    def get(self, match_key: str, value: Any) -> Dict[str, Any] | None:
        for item in self._read():
            if item.get(match_key) == value:
                return item
        return None

    def delete(self, match_key: str, value: Any) -> None:
        items = [i for i in self._read() if i.get(match_key) != value]
        self._write(items)

