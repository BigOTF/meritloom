import json
from pathlib import Path

from app.config.settings import Settings
from app.main import create_app

if __name__ == "__main__":
    app = create_app(Settings(_env_file=None, environment="test", database_url=None))
    Path("openapi.json").write_text(
        json.dumps(app.openapi(), indent=2) + "\n", encoding="utf-8"
    )
