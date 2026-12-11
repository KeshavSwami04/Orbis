"""Custom exceptions for AI service integrations."""


class GeminiUnavailableError(RuntimeError):
    """Raised when a Gemini AI operation is invoked without valid configuration."""


class EmbeddingUnavailableError(RuntimeError):
    """Raised when local embedding generation is unavailable or disabled in demo mode."""
