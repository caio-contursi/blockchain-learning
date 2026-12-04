package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.UnsupportedJwtException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {
    private final SecretKey key;
    private final Duration ttl;
    private final JwtParser parser;

    public JwtService(@Value("${blocolab.jwt.secret}") String secret,
                      @Value("${blocolab.jwt.ttl}") Duration ttl) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32 || secret.isBlank()) {
            throw new IllegalArgumentException("BLOCKLAB_JWT_SECRET must contain at least 32 bytes");
        }
        if (ttl.isZero() || ttl.isNegative()) {
            throw new IllegalArgumentException("blocolab.jwt.ttl must be positive");
        }
        this.key = new SecretKeySpec(bytes, "HmacSHA256");
        this.ttl = ttl;
        this.parser = Jwts.parser().verifyWith(key).build();
    }

    public String issue(AppUserEntity user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getId().toString())
                .claim("sid", user.getLearnerSessionId().toString())
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    public Claims parse(String token) {
        var signed = parser.parseSignedClaims(token);
        if (!Jwts.SIG.HS256.getId().equals(signed.getHeader().getAlgorithm())) {
            throw new UnsupportedJwtException("Expected an HS256 signature");
        }
        return signed.getPayload();
    }
}
