package com.example.expensetracker;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** Sends form errors as {"errors": {"field": "message"}} so the frontend can show them next to the field. */
@RestControllerAdvice
public class ApiErrors extends ResponseEntityExceptionHandler {

    /** For checks that annotations cannot express, such as "this email already has an account". */
    public static ErrorResponseException forField(HttpStatus status, String field, String message) {
        return new ErrorResponseException(status, problem(status, Map.of(field, message)), null);
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException exception,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> errors = new LinkedHashMap<>();
        exception.getFieldErrors().forEach(error -> errors.putIfAbsent(error.getField(), error.getDefaultMessage()));
        return handleExceptionInternal(exception, problem(status, errors), headers, status, request);
    }

    private static ProblemDetail problem(HttpStatusCode status, Map<String, String> errors) {
        ProblemDetail problem = ProblemDetail.forStatus(status);
        problem.setProperty("errors", errors);
        return problem;
    }
}
