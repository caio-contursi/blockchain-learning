package br.com.blocolab.controller;

import br.com.blocolab.service.AuthService;
import br.com.blocolab.service.AuthService.AuthResponse;
import br.com.blocolab.service.AuthService.UserProfileDto;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/magic-link")
    public ResponseEntity<Void> requestMagicLink(@RequestBody MagicLinkRequest request, HttpServletRequest httpRequest) {
        authService.requestMagicLink(request.email(), httpRequest.getRemoteAddr(), "pt-BR".equals(request.language()));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/verify")
    public ResponseEntity<AuthResponse> verify(@RequestHeader("X-Magic-Link-Token") String token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(authService.verifyMagicLink(token));
    }

    @GetMapping("/me")
    public ResponseEntity<UserProfileDto> me(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader
    ) {
        var user = authService.requireAuthenticatedUser(authHeader);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(authService.toProfileDto(user));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader
    ) {
        authService.logout(authHeader);
        return ResponseEntity.noContent().build();
    }

    public record MagicLinkRequest(String email, String language) {}
}
