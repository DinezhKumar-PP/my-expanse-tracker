package com.example.expensetracker;

import java.io.IOException;
import java.util.Map;

import com.example.expensetracker.user.RememberedLogins;
import com.example.expensetracker.user.Visitors;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AccountStatusException;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
import org.springframework.security.config.annotation.web.configurers.RequestCacheConfigurer;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;

/**
 * Logins use a server-side session and an HttpOnly cookie. Requests that change data must also
 * send the XSRF-TOKEN cookie's value back in an X-XSRF-TOKEN header (see frontend/src/api.js).
 */
@Configuration
class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JsonMapper json, Visitors visitors,
            RememberedLogins logins) throws Exception {
        http
            .authorizeHttpRequests(requests -> requests
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/register").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/me").permitAll()
                // All that a visitor in the demo account gets to see. The line after it closes the rest to them.
                .requestMatchers(HttpMethod.GET, "/api/categories", "/api/years/**", "/api/expenses", "/api/income", "/api/monthly",
                    "/api/targets", "/api/pace", "/api/profiles", "/api/contributions").authenticated()
                .requestMatchers(visitors::mayOnlyLook).denyAll()
                .anyRequest().authenticated())
            .csrf(CsrfConfigurer::spa)
            .formLogin(login -> login
                .loginProcessingUrl("/api/auth/login")
                .usernameParameter("login") // an email or a username
                .successHandler((request, response, user) -> {
                    logins.remember(request, user.getName());
                    response.setStatus(HttpStatus.NO_CONTENT.value());
                })
                .failureHandler((request, response, failure) -> {
                    switch (failure) {
                        case AccountStatusException closed -> refuse(response, json, closed.getMessage()); // LoginGuard says why
                        // A database problem must not be reported as a wrong password.
                        case AuthenticationServiceException ours -> response.setStatus(HttpStatus.SERVICE_UNAVAILABLE.value());
                        default -> response.setStatus(HttpStatus.UNAUTHORIZED.value());
                    }
                }))
            .logout(logout -> logout
                .logoutUrl("/api/auth/logout")
                .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
            // This is an API: answer 401 instead of redirecting to a login page.
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
                .accessDeniedHandler((request, response, denied) -> {
                    if (visitors.mayOnlyLook(request)) {
                        refuse(response, json, "This demo is only to look at. Create an account to keep your own entries.");
                    }
                    else {
                        response.sendError(HttpStatus.FORBIDDEN.value());
                    }
                }))
            .requestCache(RequestCacheConfigurer::disable);
        return http.build();
    }

    /** Says no in the way the forms expect it. */
    private static void refuse(HttpServletResponse response, JsonMapper json, String reason) throws IOException {
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        json.writeValue(response.getOutputStream(), Map.of("errors", Map.of("form", reason)));
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder(); // BCrypt
    }
}
