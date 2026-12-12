import unicodedata


def has_control_characters(value: str) -> bool:
    return any(unicodedata.category(char) == "Cc" and char not in "\n\t" for char in value)


def has_visible_text(value: str) -> bool:
    return any(
        not char.isspace() and not unicodedata.category(char).startswith("C") for char in value
    )
