package br.com.blocolab.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.AuthFeatures;
import br.com.blocolab.service.AuthService;
import br.com.blocolab.service.AuthService.AuthResponse;
import br.com.blocolab.service.AuthService.NicknameAvailability;
import br.com.blocolab.service.AuthService.RegistrationRequest;
import br.com.blocolab.service.AuthService.UserProfileDto;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Auth", description = "User accounts: sign up, log in and read your profile")
public class AuthController {

    private final AuthService authService;
    private final AuthFeatures features;

    public AuthController(AuthService authService, AuthFeatures features) {
        this.authService = authService;
        this.features = features;
    }

    @GetMapping("/config")
    public ResponseEntity<AuthFeatures.Config> config() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(features.config());
    }

    @Operation(summary = "Register a User account (nickname and password)",
            description = "Answers 202; the account can log in right away. A nickname listed as Admin cannot be registered.")
    @SecurityRequirements
    @ApiResponse(responseCode = "202", description = "Account created")
    @ApiResponse(responseCode = "400", description = "Nickname or password breaks a rule",
            content = @Content(schema = @Schema(implementation = AuthService.FieldError.class)))
    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegistrationRequest request, HttpServletRequest httpRequest) {
        var fieldError = authService.register(request, httpRequest.getRemoteAddr());
        if (fieldError.isPresent()) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(fieldError.get());
        }
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore())
                .body(Map.of("message", "auth.registrationAccepted"));
    }

    @GetMapping("/nickname-available")
    public ResponseEntity<NicknameAvailability> nicknameAvailable(
            @RequestParam(required = false) String nickname, HttpServletRequest httpRequest) {
        var availability = authService.nicknameAvailability(nickname, httpRequest.getRemoteAddr());
        if (availability.isEmpty()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).cacheControl(CacheControl.noStore())
                    .body(new NicknameAvailability(false, List.of("nickname.rateLimited")));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(availability.get());
    }

    @Operation(summary = "Log in and get a JWT", description = "Copy `token` and press Authorize to use it.")
    @SecurityRequirements
    @ApiResponse(responseCode = "200", description = "Signed in",
            content = @Content(schema = @Schema(implementation = AuthService.AuthResponse.class)))
    @ApiResponse(responseCode = "401", description = "Incorrect nickname or password",
            content = @Content(schema = @Schema(implementation = LoginError.class)))
    @ApiResponse(responseCode = "429", description = "Too many attempts", content = @Content)
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        var result = authService.login(request.nickname(), request.email(), request.password(), httpRequest.getRemoteAddr());
        if (result.session() != null) {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result.session());
        }
        boolean portuguese = "pt".equals(httpRequest.getLocale().getLanguage());
        return switch (result.failure()) {
            case INCORRECT_CREDENTIALS -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .cacheControl(CacheControl.noStore())
                    .body(new LoginError("incorrect_credentials", portuguese ? "Apelido ou senha incorretos" : "Incorrect nickname or password"));
            case RATE_LIMITED -> ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.RETRY_AFTER, Long.toString(result.retryAfterSeconds()))
                    .body(new LoginError("login_rate_limited",
                            portuguese ? "Muitas tentativas. Tente novamente mais tarde." : "Too many attempts. Try again later."));
        };
    }

    @PostMapping("/password/forgot")
    public ResponseEntity<Void> forgotPassword(@RequestBody(required = false) AccountEmailRequest request,
                                               HttpServletRequest httpRequest) {
        features.requireEmailLogin();
        if (request != null) {
            authService.requestPasswordReset(request.email(), httpRequest.getRemoteAddr(), prefersPortuguese(request.language(), httpRequest));
        }
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/password/reset")
    public ResponseEntity<?> resetPassword(@RequestBody ResetPasswordRequest request) {
        var fieldError = authService.resetPassword(request.token(), request.newPassword());
        if (fieldError.isPresent()) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(fieldError.get());
        }
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @Operation(summary = "Your profile, including your role (USER, DEV or ADMIN)")
    @ApiResponse(responseCode = "200", description = "The signed-in account")
    @ApiResponse(responseCode = "401", description = "No valid token", content = @Content)
    @GetMapping("/me")
    public ResponseEntity<UserProfileDto> me(
            @AuthenticationPrincipal AppUserEntity user
    ) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(authService.toProfileDto(user));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader
    ) {
        authService.logout(authHeader);
        return ResponseEntity.noContent().build();
    }

    private static boolean prefersPortuguese(String language, HttpServletRequest request) {
        return language == null ? "pt".equals(request.getLocale().getLanguage()) : "pt-BR".equals(language);
    }

    public record AccountEmailRequest(String email, String language) {}
    public record LoginRequest(String nickname, String email, String password) {}
    public record LoginError(String code, String message) {}
    public record ResetPasswordRequest(String token, String newPassword) {}
}
