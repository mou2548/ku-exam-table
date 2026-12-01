import unicodedata

DROPPED_CATEGORIES = ("Mn", "Co")


def base_letters(text):
    return "".join(char for char in text if unicodedata.category(char) not in DROPPED_CATEGORIES)
