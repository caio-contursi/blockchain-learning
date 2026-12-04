package br.com.blocolab.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Switches for the sign-in methods that sit beside nickname + password. Both are off by default: the code stays
 * in place and is turned back on with BLOCKLAB_EMAIL_LOGIN_ENABLED and BLOCKLAB_GITHUB_LOGIN_ENABLED.
 */
@Component
public class AuthFeatures {
    private final boolean emailLogin;
    private final boolean github;

    public AuthFeatures(@Value("${blocolab.auth.email-login-enabled:false}") boolean emailLogin,
                        @Value("${blocolab.auth.github-enabled:false}") boolean github) {
        this.emailLogin = emailLogin;
        this.github = github;
    }

    public boolean emailLoginEnabled() {
        return emailLogin;
    }

    public boolean githubEnabled() {
        return github;
    }

    public void requireEmailLogin() {
        if (!emailLogin) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    public void requireGitHub() {
        if (!github) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    public record Config(boolean emailLoginEnabled, boolean githubEnabled) {}

    public Config config() {
        return new Config(emailLogin, github);
    }
}
