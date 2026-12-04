package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Decides who is an administrator. There is no role column: an account is an admin when its nickname is
 * listed (comma-separated, case-insensitive) in the BLOCKLAB_ADMIN_NICKNAMES environment variable.
 */
@Service
public class AdminAccess {
    private final Set<String> nicknames;

    public AdminAccess(@Value("${BLOCKLAB_ADMIN_NICKNAMES:${blocolab.admin.nicknames:}}") String configured) {
        this.nicknames = parse(configured);
    }

    static Set<String> parse(String configured) {
        if (configured == null) return Set.of();
        return Arrays.stream(configured.split(","))
                .map(String::strip)
                .filter(value -> !value.isEmpty())
                .map(NicknamePolicy::normalize)
                .collect(Collectors.toUnmodifiableSet());
    }

    /** Normalized (lower-case) admin nicknames. */
    public Set<String> nicknames() {
        return nicknames;
    }

    public boolean isAdmin(AppUserEntity user) {
        return user != null && user.getNicknameLower() != null && nicknames.contains(user.getNicknameLower());
    }

    /** Returns the user when they are an admin; otherwise answers 403 so that admin endpoints stay private. */
    public AppUserEntity require(AppUserEntity user) {
        if (!isAdmin(user)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso restrito a administradores.");
        }
        return user;
    }
}
