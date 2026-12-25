package com.skmstore.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Date;

@Component
public class JwtUtil {

    private static final Logger log = LoggerFactory.getLogger(JwtUtil.class);
    public static final String DEFAULT_DEV_SECRET = "skm-mangoes-store-jwt-secret-key-2026-change-in-production";

    private final SecretKey key;
    private final long expirationMs;

    @Autowired
    public JwtUtil(@Value("${app.jwt.secret}") String secret,
                   @Value("${app.jwt.expiration-ms}") long expirationMs,
                   Environment environment) {
        if (secret == null || secret.isBlank() || DEFAULT_DEV_SECRET.equals(secret)) {
            if (environment != null && environment.acceptsProfiles(Profiles.of("prod"))) {
                throw new IllegalStateException("app.jwt.secret must be configured with a non-default secret in prod profile");
            }
            log.warn("Using default development JWT secret. Set JWT_SECRET before deploying to production.");
        }
        this.key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(
                java.util.Base64.getEncoder().encodeToString(secret.getBytes())
        ));
        this.expirationMs = expirationMs;
    }

    public JwtUtil(String secret, long expirationMs) {
        this(secret, expirationMs, null);
    }

    public String generateToken(String phone, String role, Long userId) {
        return Jwts.builder()
                .subject(phone)
                .claim("role", role)
                .claim("userId", userId)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + expirationMs))
                .signWith(key)
                .compact();
    }

    public String getPhoneFromToken(String token) {
        return getClaims(token).getPayload().getSubject();
    }

    public String getRoleFromToken(String token) {
        return getClaims(token).getPayload().get("role", String.class);
    }

    public Long getUserIdFromToken(String token) {
        return getClaims(token).getPayload().get("userId", Long.class);
    }

    public boolean validateToken(String token) {
        try {
            getClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    private Jws<Claims> getClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token);
    }
}
