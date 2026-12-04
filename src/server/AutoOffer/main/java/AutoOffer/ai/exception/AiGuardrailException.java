package AutoOffer.ai.exception;

import AutoOffer.exception.ErrorCode;

public class AiGuardrailException extends RuntimeException {
    private final ErrorCode errorCode;

    public AiGuardrailException(ErrorCode errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public ErrorCode getErrorCode() {
        return errorCode;
    }
}
