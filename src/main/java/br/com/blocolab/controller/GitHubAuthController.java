package br.com.blocolab.controller;

import br.com.blocolab.service.AuthFeatures;
import br.com.blocolab.service.AuthService;
import br.com.blocolab.service.AuthService.AuthResponse;
import br.com.blocolab.service.GitHubOAuthService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.time.Duration;
import java.util.Arrays;

@RestController
@RequestMapping("/api/auth/github")
public class GitHubAuthController {
    private static final String STATE = "blocklab_github_state";
    private static final String SESSION = "blocklab_github_session";
    private final GitHubOAuthService github;
    private final AuthService auth;
    private final AuthFeatures features;

    public GitHubAuthController(GitHubOAuthService github, AuthService auth, AuthFeatures features) {
        this.github = github;
        this.auth = auth;
        this.features = features;
    }

    @GetMapping("/status")
    public ResponseEntity<Availability> status() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Availability(features.githubEnabled() && github.enabled()));
    }

    @GetMapping
    public ResponseEntity<Void> begin() {
        features.requireGitHub();
        var authorization = github.begin();
        return redirect(authorization.url())
                .header(HttpHeaders.SET_COOKIE, cookie(STATE, authorization.browserFlow(), Duration.ofMinutes(10)).toString())
                .header(HttpHeaders.SET_COOKIE, clear(SESSION))
                .build();
    }

    @GetMapping("/callback")
    public ResponseEntity<Void> callback(@RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state,
                                         HttpServletRequest request) {
        features.requireGitHub();
        github.requireEnabled();
        try {
            var identity = github.complete(code, state, readCookie(request, STATE));
            var session = auth.loginWithGitHub(identity.email(), identity.login(), identity.fullName());
            return redirect(URI.create("/#github-sign-in"))
                    .header(HttpHeaders.SET_COOKIE, clear(STATE))
                    .header(HttpHeaders.SET_COOKIE, cookie(SESSION, session.token(), Duration.ofMinutes(1)).toString())
                    .build();
        } catch (ResponseStatusException failure) {
            return redirect(URI.create("/#github-sign-in-error"))
                    .header(HttpHeaders.SET_COOKIE, clear(STATE), clear(SESSION))
                    .build();
        }
    }

    @PostMapping("/session")
    public ResponseEntity<AuthResponse> session(@RequestHeader(value = "X-BlockLab-OAuth", required = false) String marker,
                                               HttpServletRequest request) {
        features.requireGitHub();
        github.requireEnabled();
        if (!"github".equals(marker)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore()).build();
        }
        String token = readCookie(request, SESSION);
        try {
            var user = auth.requireAuthenticatedUser(token == null ? null : "Bearer " + token);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.SET_COOKIE, clear(SESSION))
                    .body(new AuthResponse(token, auth.toProfileDto(user)));
        } catch (ResponseStatusException failure) {
            return ResponseEntity.status(failure.getStatusCode()).cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.SET_COOKIE, clear(SESSION)).build();
        }
    }

    private static ResponseEntity.BodyBuilder redirect(URI location) {
        return ResponseEntity.status(HttpStatus.SEE_OTHER).location(location)
                .cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer");
    }

    private String cookieName(String name) {
        return github.secureCallback() ? "__Host-" + name : name;
    }

    private ResponseCookie cookie(String name, String value, Duration maxAge) {
        return ResponseCookie.from(cookieName(name), value).path("/").httpOnly(true)
                .secure(github.secureCallback()).sameSite(STATE.equals(name) ? "Lax" : "Strict").maxAge(maxAge).build();
    }

    private String clear(String name) {
        return cookie(name, "", Duration.ZERO).toString();
    }

    private String readCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        return cookies == null ? null : Arrays.stream(cookies)
                .filter(cookie -> cookie.getName().equals(cookieName(name))).map(Cookie::getValue).findFirst().orElse(null);
    }

    public record Availability(boolean enabled) {}
}
