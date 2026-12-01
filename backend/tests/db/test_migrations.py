from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect

from app.db.base import Base

BACKEND = Path(__file__).resolve().parents[2]


def make_config(database_url):
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "migrations"))
    config.set_main_option("sqlalchemy.url", database_url)
    return config


def test_migrations_match_the_models(tmp_path):
    database_url = f"sqlite:///{tmp_path / 'test.db'}"
    command.upgrade(make_config(database_url), "head")
    engine = create_engine(database_url)
    with engine.connect() as connection:
        context = MigrationContext.configure(connection)
        assert compare_metadata(context, Base.metadata) == []


def test_downgrade_removes_every_table(tmp_path):
    database_url = f"sqlite:///{tmp_path / 'test.db'}"
    config = make_config(database_url)
    command.upgrade(config, "head")
    command.downgrade(config, "base")
    assert inspect(create_engine(database_url)).get_table_names() == ["alembic_version"]
