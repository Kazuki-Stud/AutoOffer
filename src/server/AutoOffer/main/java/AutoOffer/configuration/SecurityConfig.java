package AutoOffer.configuration;

import AutoOffer.exception.ErrorCode;
import AutoOffer.security.AdminJwtFilter;
import AutoOffer.security.DeviceTokenAuthFilter;
import AutoOffer.security.SecurityConstants;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@Configuration
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final CorrelationIdFilter correlationIdFilter;
    private final DeviceTokenAuthFilter deviceTokenAuthFilter;
    private final AdminJwtFilter adminJwtFilter;
    private final ObjectProvider<ObjectMapper> objectMapperProvider;

    private static final List<IpAddressMatcher> INTERNAL_PROMETHEUS_NETS = List.of(
            new IpAddressMatcher("127.0.0.0/8"),
            new IpAddressMatcher("::1/128"),
            new IpAddressMatcher("10.0.0.0/8"),
            new IpAddressMatcher("172.16.0.0/12"),
            new IpAddressMatcher("192.168.0.0/16")
    );

    @Value("${app.cors.allowed-origins:http://localhost:*,http://127.0.0.1:*,https://kazuki-stud.github.io,chrome-extension://*}")
    private String allowedOrigins;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .cors(Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .headers(headers -> headers
                        .contentTypeOptions(Customizer.withDefaults())
                        .frameOptions(frame -> frame.deny())
                        .referrerPolicy(ref -> ref.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
                        .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'none'; frame-ancestors 'none'")))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                        .requestMatchers("/api/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/actuator/prometheus").access((authentication, context) -> {
                            Authentication authObj = authentication.get();
                            boolean isAdmin = authObj != null
                                    && authObj.isAuthenticated()
                                    && authObj.getAuthorities().stream()
                                            .anyMatch(a -> SecurityConstants.ROLE_ADMIN.equals(a.getAuthority()));
                            boolean isInternal = isInternalNetwork(context.getRequest().getRemoteAddr());
                            return new AuthorizationDecision(isAdmin || isInternal);
                        })
                        .requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**", "/v3/api-docs.yaml").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/devices/register").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/admin/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/registry/**",
                                "/api/vacancies/**",
                                "/api/dictionaries/**",
                                "/api/skills/**",
                                "/api/analytics/**",
                                "/api/ai/templates"
                        ).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/removal-requests").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/vacancies/**", "/api/selectors/**").hasRole(SecurityConstants.ROLE_DEVICE_SHORT)
                        .requestMatchers("/api/ai/**").hasRole(SecurityConstants.ROLE_DEVICE_SHORT)
                        .requestMatchers("/api/admin/**").hasRole(SecurityConstants.ROLE_ADMIN_SHORT)
                        .anyRequest().authenticated()
                    )
                    .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((req, res, authEx) ->
                            writeErrorJson(res, HttpServletResponse.SC_UNAUTHORIZED, ErrorCode.UNAUTHORIZED, "Authentication required"))
                        .accessDeniedHandler((req, res, accessEx) ->
                            writeErrorJson(res, HttpServletResponse.SC_FORBIDDEN, ErrorCode.FORBIDDEN, "Access denied"))
                    )
                    .addFilterBefore(deviceTokenAuthFilter, UsernamePasswordAuthenticationFilter.class)
                    .addFilterBefore(correlationIdFilter, DeviceTokenAuthFilter.class)
                    .addFilterAfter(adminJwtFilter, DeviceTokenAuthFilter.class)
                    .build();
                }

                private void writeErrorJson(HttpServletResponse res, int status, ErrorCode code, String message) throws IOException {
                    res.setStatus(status);
                    res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    ObjectMapper mapper = objectMapperProvider.getIfAvailable(ObjectMapper::new);
                    mapper.writeValue(res.getOutputStream(), Map.of(
                            "timestamp", OffsetDateTime.now().toString(),
                            "status", status,
                            "code", code.name(),
                            "message", message,
                            "details", Map.of()
                    ));
                }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOriginPatterns(Arrays.stream(allowedOrigins.split(",")).map(String::trim).toList());
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("*"));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cfg);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration cfg) throws Exception {
        return cfg.getAuthenticationManager();
    }

    private static boolean isInternalNetwork(String remoteAddr) {
        if (remoteAddr == null || remoteAddr.isBlank()) {
            return false;
        }
        String cleanIp = remoteAddr.split("%")[0].trim();
        for (IpAddressMatcher matcher : INTERNAL_PROMETHEUS_NETS) {
            if (matcher.matches(cleanIp)) {
                return true;
            }
        }
        return false;
    }
}
