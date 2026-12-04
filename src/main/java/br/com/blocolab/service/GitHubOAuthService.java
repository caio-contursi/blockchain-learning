package br.com.blocolab.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class GitHubOAuthService {
    public static final String CALLBACK_PATH = "/api/auth/github/callback";
    private static final String GITHUB = "https://github.com/login/oauth";
    private static final String API = "https://api.github.com";
    private final RestClient http;
    private final String clientId;
    private final String clientSecret;
    private final URI callback;

    public GitHubOAuthService(RestClient.Builder builder,
                              @Value("${blocolab.auth.github.client-id}") String clientId,
                              @Value("${blocolab.auth.github.client-secret}") String clientSecret,
                              @Value("${blocolab.auth.github.redirect-uri}") String redirectUri,
                              @Value("${blocolab.auth.public-url}") String publicUrl) {
        this.http = builder.build();
        this.clientId = clientId.strip();
        this.clientSecret = clientSecret.strip();
        this.callback = !enabled() ? null : URI.create(redirectUri.isBlank()
                ? publicUrl.replaceFirst("/+$", "") + CALLBACK_PATH : redirectUri.strip());
        if (enabled() && (callback.getHost() == null || callback.getRawUserInfo() != null
                || callback.getRawQuery() != null || callback.getRawFragment() != null
                || (!secureCallback() && !("http".equalsIgnoreCase(callback.getScheme())
                    && ("localhost".equalsIgnoreCase(callback.getHost()) || "127.0.0.1".equals(callback.getHost())))))) {
            throw new IllegalArgumentException("GitHub callback must be an HTTPS URL or an HTTP loopback URL");
        }
    }

    public boolean enabled() {
        return !clientId.isEmpty() && !clientSecret.isEmpty();
    }

    public boolean secureCallback() {
        return callback != null && "https".equalsIgnoreCase(callback.getScheme());
    }

    public void requireEnabled() {
        if (!enabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "GitHub sign-in is not configured.");
        }
    }

    public Authorization begin() {
        requireEnabled();
        String state = AccountTokenService.randomToken();
        String verifier = AccountTokenService.randomToken();
        byte[] digest = HexFormat.of().parseHex(AccountTokenService.hash(verifier));
        String challenge = Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        URI authorizationUrl = UriComponentsBuilder.fromUriString(GITHUB + "/authorize")
                .queryParam("client_id", "{clientId}")
                .queryParam("redirect_uri", "{callback}")
                .queryParam("scope", "user:email")
                .queryParam("state", state)
                .queryParam("code_challenge", challenge)
                .queryParam("code_challenge_method", "S256")
                .encode().buildAndExpand(clientId, callback.toString()).toUri();
        return new Authorization(authorizationUrl, state + "." + verifier);
    }

    public Identity complete(String code, String state, String browserFlow) {
        requireEnabled();
        String[] flow = browserFlow == null ? new String[0] : browserFlow.split("\\.", -1);
        if (code == null || code.isBlank() || !AccountTokenService.validToken(state) || flow.length != 2
                || !AccountTokenService.validToken(flow[0]) || !AccountTokenService.validToken(flow[1])
                || !MessageDigest.isEqual(state.getBytes(StandardCharsets.US_ASCII),
                    flow[0].getBytes(StandardCharsets.US_ASCII))) {
            throw oauthFailure();
        }

        var form = new LinkedMultiValueMap<String, String>();
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        form.add("code", code);
        form.add("redirect_uri", callback.toString());
        form.add("code_verifier", flow[1]);
        try {
            var token = http.post().uri(GITHUB + "/access_token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).accept(MediaType.APPLICATION_JSON)
                    .body(form).retrieve().body(Token.class);
            if (token == null || token.accessToken() == null || token.accessToken().isBlank()) {
                throw oauthFailure();
            }
            var profile = githubGet("/user", token.accessToken(), Profile.class);
            var emails = githubGet("/user/emails", token.accessToken(), Email[].class);
            if (profile == null || profile.login() == null || emails == null) {
                throw oauthFailure();
            }
            return Arrays.stream(emails)
                    .filter(email -> email != null && email.primary() && email.verified() && email.email() != null)
                    .findFirst().map(email -> new Identity(email.email(), profile.login(), profile.name()))
                    .orElseThrow(GitHubOAuthService::oauthFailure);
        } catch (RestClientException failure) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "GitHub sign-in is temporarily unavailable.");
        }
    }

    private <T> T githubGet(String path, String token, Class<T> type) {
        return http.get().uri(API + path)
                .header("Authorization", "Bearer " + token)
                .header("User-Agent", "BlockLab")
                .accept(MediaType.parseMediaType("application/vnd.github+json"))
                .retrieve().body(type);
    }

    private static ResponseStatusException oauthFailure() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "GitHub sign-in could not be verified.");
    }

    public record Authorization(URI url, String browserFlow) {}
    public record Identity(String email, String login, String fullName) {}
    private record Token(@JsonProperty("access_token") String accessToken) {}
    private record Profile(String login, String name) {}
    private record Email(String email, boolean primary, boolean verified) {}
}
