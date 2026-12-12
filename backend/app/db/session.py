import os

from sqlalchemy import create_engine


def make_engine(url=None):
    return create_engine(url or os.environ["DATABASE_URL"], hide_parameters=True)
