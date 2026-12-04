package br.com.blocolab;

import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.service.JwtService;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.security.SignatureException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {
    static final String TEST_SECRET = "test-only-secret-for-blocklab-jwt-checks";
    private final JwtService service = new JwtService(TEST_SECRET, Duration.ofDays(7));
    private final AppUserEntity user = new AppUserEntity();

    @BeforeEach
    void setUp() {
        user.setId(UUID.randomUUID());
        user.setLearnerSessionId(UUID.randomUUID());
    }

    @Test
    void issuesAndParsesUserAndSessionClaims() {
        var claims = service.parse(service.issue(user));
        assertThat(claims.getSubject()).isEqualTo(user.getId().toString());
        assertThat(claims.get("sid")).isEqualTo(user.getLearnerSessionId().toString());
        assertThat(claims.getId()).isNotBlank();
        assertThat(claims.getExpiration().toInstant())
                .isEqualTo(claims.getIssuedAt().toInstant().plus(Duration.ofDays(7)));
    }

    @Test
    void rejectsExpiredToken() {
        var shortLivedService = new JwtService(TEST_SECRET, Duration.ofNanos(1));
        String token = shortLivedService.issue(user);
        assertThatThrownBy(() -> service.parse(token)).isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void rejectsTamperedSignature() {
        String token = service.issue(user);
        int signatureIndex = token.lastIndexOf('.') + 1;
        char replacement = token.charAt(signatureIndex) == 'A' ? 'B' : 'A';
        String tampered = token.substring(0, signatureIndex) + replacement + token.substring(signatureIndex + 1);
        assertThatThrownBy(() -> service.parse(tampered)).isInstanceOf(SignatureException.class);
    }
}
