package AutoOffer.exception;

import AutoOffer.ai.exception.AiGuardrailException;
import AutoOffer.ai.exception.AiProviderException;
import AutoOffer.ai.exception.AiRateLimitException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    private static final String SQLSTATE_UNIQUE_VIOLATION = "23505";
    private static final String SQLSTATE_CHECK_VIOLATION = "23514";
    private static final String SQLSTATE_FOREIGN_KEY_VIOLATION = "23503";
    private static final String SQLSTATE_NOT_NULL_VIOLATION = "23502";
    private static final String SQLSTATE_INSUFFICIENT_PRIVILEGE = "42501";
    private static final String SQLSTATE_NO_DATA_FOUND = "P0002";

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponseBody> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fields = new HashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(e -> fields.put(e.getField(), e.getDefaultMessage()));
        return ResponseEntity.badRequest().body(new ErrorResponseBody(
                OffsetDateTime.now(),
                HttpStatus.BAD_REQUEST.value(),
                ErrorCode.VALIDATION_ERROR,
                "Request validation failed",
                fields));
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MissingServletRequestParameterException.class,
            MethodArgumentTypeMismatchException.class,
            HandlerMethodValidationException.class
    })
    public ResponseEntity<ErrorResponseBody> handleBadRequest(Exception ex) {
        return error(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_ERROR, "Malformed or invalid request parameter");
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ErrorResponseBody> handleResponseStatus(ResponseStatusException ex) {
        int status = ex.getStatusCode().value();
        ErrorCode code = switch (status) {
            case 401 -> ErrorCode.UNAUTHORIZED;
            case 403 -> ErrorCode.FORBIDDEN;
            case 404 -> ErrorCode.RESOURCE_NOT_FOUND;
            case 409 -> ErrorCode.CONFLICT;
            default -> status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.VALIDATION_ERROR;
        };
        String message = ex.getReason() != null ? ex.getReason() : ex.getMessage();
        return ResponseEntity.status(status).body(ErrorResponseBody.of(status, code, message));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponseBody> handleAccessDenied(AccessDeniedException ex) {
        return error(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Access denied");
    }

    @ExceptionHandler(AiGuardrailException.class)
    public ResponseEntity<ErrorResponseBody> handleAiGuardrail(AiGuardrailException ex) {
        return error(HttpStatus.BAD_REQUEST, ex.getErrorCode(), ex.getMessage());
    }

    @ExceptionHandler(AiRateLimitException.class)
    public ResponseEntity<ErrorResponseBody> handleAiRateLimit(AiRateLimitException ex) {
        return error(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.RATE_LIMIT_EXCEEDED, ex.getMessage());
    }

    @ExceptionHandler(AiProviderException.class)
    public ResponseEntity<ErrorResponseBody> handleAiProvider(AiProviderException ex) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.AI_PROVIDER_UNAVAILABLE, ex.getMessage());
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ErrorResponseBody> handleDatabaseError(DataAccessException ex) {
        Throwable root = ex.getMostSpecificCause();
        if (root instanceof SQLException sqlEx) {
            String state = sqlEx.getSQLState();
            if (SQLSTATE_UNIQUE_VIOLATION.equals(state)) {
                return error(HttpStatus.CONFLICT, ErrorCode.CONFLICT, "Duplicate record violates unique constraint");
            }
            if (SQLSTATE_CHECK_VIOLATION.equals(state)
                    || SQLSTATE_FOREIGN_KEY_VIOLATION.equals(state)
                    || SQLSTATE_NOT_NULL_VIOLATION.equals(state)) {
                log.warn("Database policy/integrity violation [sqlState={}]: {}", state, sqlEx.getMessage());
                return error(
                        HttpStatus.BAD_REQUEST,
                        ErrorCode.DB_POLICY_VIOLATION,
                        "Request violates data integrity or policy constraints");
            }
            if (SQLSTATE_INSUFFICIENT_PRIVILEGE.equals(state)) {
                return error(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, "Insufficient database privileges");
            }
            if (SQLSTATE_NO_DATA_FOUND.equals(state)) {
                return error(HttpStatus.NOT_FOUND, ErrorCode.RESOURCE_NOT_FOUND, "Requested record was not found");
            }
        }
        log.warn("Database access error", ex);
        return error(HttpStatus.BAD_REQUEST, ErrorCode.DB_POLICY_VIOLATION, "Data integrity violation");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponseBody> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex) {
        return error(HttpStatus.METHOD_NOT_ALLOWED, ErrorCode.VALIDATION_ERROR, "HTTP method not allowed for this endpoint");
    }

    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    public ResponseEntity<Void> handleNotAcceptable(HttpMediaTypeNotAcceptableException ex) {
        return ResponseEntity.status(HttpStatus.NOT_ACCEPTABLE).build();
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponseBody> handleNoResourceFound(NoResourceFoundException ex) {
        return error(HttpStatus.NOT_FOUND, ErrorCode.RESOURCE_NOT_FOUND, "Requested resource was not found");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponseBody> handleOther(Exception ex) {
        log.error("Unhandled exception", ex);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, ErrorCode.INTERNAL_ERROR, "Internal server error");
    }

    private static ResponseEntity<ErrorResponseBody> error(HttpStatus status, ErrorCode code, String message) {
        return ResponseEntity.status(status).body(ErrorResponseBody.of(status.value(), code, message));
    }
}