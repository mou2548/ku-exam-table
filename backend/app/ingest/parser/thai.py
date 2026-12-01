import unicodedata


def base_letters(text):
    return "".join(char for char in text if unicodedata.category(char) != "Mn")
