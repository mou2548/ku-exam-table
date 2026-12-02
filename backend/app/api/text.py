import unicodedata


def has_visible_text(value: str) -> bool:
    return any(
        not char.isspace() and not unicodedata.category(char).startswith("C") for char in value
    )
