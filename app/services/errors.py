class TwiggyError(Exception):
    """A deliberate, user-facing failure. `code` is stable and machine-readable."""

    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message
        self.status = status


class NotFound(TwiggyError):
    def __init__(self, what: str):
        super().__init__("NOT_FOUND", f"{what} not found", status=404)
