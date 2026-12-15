package AutoOffer.service.impl;

import AutoOffer.service.SelectorService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class SelectorServiceImpl implements SelectorService {

    private static final Pattern UNSAFE = Pattern.compile(
            "(javascript:|<\\s*script|https?://|data:)", Pattern.CASE_INSENSITIVE
    );

    private final NamedParameterJdbcTemplate jdbc;

    @Override
    @Transactional
    public UUID submitSelector(
            UUID deviceId,
            UUID platformId,
            UUID taskId,
            UUID elementTypeId,
            String urlPattern,
            String kind,
            String selectorString) {
        String trimmed = selectorString == null ? "" : selectorString.trim();
        if (trimmed.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selector must not be blank");
        }
        if (UNSAFE.matcher(trimmed).find()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selector must not contain scripts or URLs");
        }
        validateSelectorSyntax(trimmed, kind);
        return jdbc.queryForObject("""
                SELECT autooffer.submit_selector(
                    CAST(:deviceId AS uuid),
                    CAST(:platformId AS uuid),
                    CAST(:taskId AS uuid),
                    CAST(:elementTypeId AS uuid),
                    CAST(:urlPattern AS varchar),
                    CAST(:kind AS varchar),
                    CAST(:selectorString AS text)
                )
                """,
                new MapSqlParameterSource()
                        .addValue("deviceId", deviceId)
                        .addValue("platformId", platformId)
                        .addValue("taskId", taskId)
                        .addValue("elementTypeId", elementTypeId)
                        .addValue("urlPattern", urlPattern)
                        .addValue("kind", kind)
                        .addValue("selectorString", trimmed),
                UUID.class);
    }

    private static void validateSelectorSyntax(String selector, String kind) {
        int parens = 0;
        int brackets = 0;
        char activeQuote = 0;
        boolean escaped = false;

        for (int i = 0; i < selector.length(); i++) {
            char ch = selector.charAt(i);
            if (escaped) {
                escaped = false;
                continue;
            }
            if (ch == '\\') {
                escaped = true;
                continue;
            }
            if (activeQuote != 0) {
                if (ch == activeQuote) {
                    activeQuote = 0;
                }
                continue;
            }
            if (ch == '\'' || ch == '"') {
                activeQuote = ch;
            } else if (ch == '(') {
                parens++;
            } else if (ch == ')') {
                parens--;
                if (parens < 0) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST, "Selector has unbalanced parentheses");
                }
            } else if (ch == '[') {
                brackets++;
            } else if (ch == ']') {
                brackets--;
                if (brackets < 0) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST, "Selector has unbalanced brackets");
                }
            }
        }
        if (activeQuote != 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selector has unclosed quote");
        }
        if (parens != 0 || brackets != 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Selector has unbalanced brackets or parentheses");
        }
        if ("css".equals(kind) && selector.matches(".*[>,+~]\\s*$")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "CSS selector must not end with a dangling combinator");
        }
    }
}
