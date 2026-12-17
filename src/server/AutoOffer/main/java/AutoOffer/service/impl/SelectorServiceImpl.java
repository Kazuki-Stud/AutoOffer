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
            "(javascript:|vbscript:|data:|blob:|file:|https?://|<\\s*[a-z/!]"
                    + "|(?:^|[\\s\"'\\[;])on(?:abort|blur|change|click|dblclick|error|focus|input|keydown|keypress|keyup|load|mousedown|mousemove|mouseout|mouseover|mouseup|reset|resize|scroll|select|submit|unload|pointer\\w+|touch\\w+)\\s*="
                    + "|expression\\s*\\(|url\\s*\\(|@import|-moz-binding|behavior\\s*:|\\\\[0-9a-f]{2,6}|[\\x00-\\x1f\\x7f])",
            Pattern.CASE_INSENSITIVE
    );
    private static final int MAX_NESTING_DEPTH = 10;
    private static final String KIND_CSS = "css";
    private static final String KIND_XPATH = "xpath";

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
                if (parens > MAX_NESTING_DEPTH) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST, "Selector nesting depth exceeds maximum allowed");
                }
            } else if (ch == ')') {
                parens--;
                if (parens < 0) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST, "Selector has unbalanced parentheses");
                }
            } else if (ch == '[') {
                brackets++;
                if (brackets > MAX_NESTING_DEPTH) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST, "Selector nesting depth exceeds maximum allowed");
                }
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
        if (KIND_CSS.equals(kind) && selector.matches(".*[>,+~]\\s*$")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "CSS selector must not end with a dangling combinator");
        }
        if (KIND_XPATH.equals(kind)
                && !selector.startsWith("/")
                && !selector.startsWith("./")
                && !selector.startsWith("(")
                && !selector.startsWith("id(")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "XPath selector must start with '/', './', '(', or 'id('");
        }
    }
}
