"""Custom application exceptions."""


class AppException(Exception):
    def __init__(self, message: str, code: str, status_code: int = 400):
        self.message = message
        self.code = code
        self.status_code = status_code
        super().__init__(message)


class AudioProcessingError(AppException):
    def __init__(self, message: str = "Failed to process audio file"):
        super().__init__(message, "AUDIO_PROCESSING_ERROR", 422)


class InvalidAudioFormat(AppException):
    def __init__(self, fmt: str = ""):
        msg = f"Unsupported audio format: {fmt}" if fmt else "Unsupported audio format"
        super().__init__(msg, "INVALID_AUDIO_FORMAT", 415)


class AudioTooLong(AppException):
    def __init__(self, limit: int):
        super().__init__(f"Audio exceeds {limit}s limit", "AUDIO_TOO_LONG", 413)


class FileTooLarge(AppException):
    def __init__(self, limit_mb: int):
        super().__init__(f"File exceeds {limit_mb}MB limit", "FILE_TOO_LARGE", 413)


class ModelNotLoaded(AppException):
    def __init__(self):
        super().__init__("ML models not loaded", "MODEL_NOT_LOADED", 503)


class JobNotFound(AppException):
    def __init__(self, job_id: str):
        super().__init__(f"Job {job_id} not found", "JOB_NOT_FOUND", 404)


class DetectionNotFound(AppException):
    def __init__(self, detection_id: str):
        super().__init__(f"Detection {detection_id} not found", "DETECTION_NOT_FOUND", 404)


class Unauthorized(AppException):
    def __init__(self, message: str = "Not authenticated"):
        super().__init__(message, "UNAUTHORIZED", 401)


class Forbidden(AppException):
    def __init__(self, message: str = "Access denied"):
        super().__init__(message, "FORBIDDEN", 403)


class UserNotFound(AppException):
    def __init__(self):
        super().__init__("User not found", "USER_NOT_FOUND", 404)


class UserAlreadyExists(AppException):
    def __init__(self, email: str):
        super().__init__(f"User with email {email} already exists", "USER_EXISTS", 409)


class InvalidCredentials(AppException):
    def __init__(self):
        super().__init__("Invalid email or password", "INVALID_CREDENTIALS", 401)
