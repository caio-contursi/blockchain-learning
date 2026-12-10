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
 * Decides who has administrator rights. An account is an Admin when its nickname is listed (comma-separated,
 * case-insensitive) in the BLOCKLAB_ADMIN_NICKNAMES environment variable; Admin is never stored. An account whose
 * stored role is DEV (V21) has the same rights, except that only an Admin creates Devs or resets an Admin's password.
 */
@Service
public class AdminAccess {
    public static final String ADMIN = "ADMIN";
    public static final String DEV = "DEV";
    public static final String USER = "USER";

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

    public boolean isDev(AppUserEntity user) {
        return user != null && DEV.equals(user.getRole());
    }

    /** Admin or Dev: the rights of the admin endpoints. */
    public boolean hasAdminRights(AppUserEntity user) {
        return isAdmin(user) || isDev(user);
    }

    /** ADMIN, DEV or USER, as shown on the profile. An env-listed Admin wins over a stored DEV role. */
    public String roleOf(AppUserEntity user) {
        return isAdmin(user) ? ADMIN : isDev(user) ? DEV : USER;
    }

    /** Returns the user when they have admin rights (Admin or Dev); otherwise answers 403. */
    public AppUserEntity require(AppUserEntity user) {
        if (!hasAdminRights(user)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso restrito a administradores.");
        }
        return user;
    }

    /** Returns the user only when they are an env-listed Admin; a Dev gets 403. */
    public AppUserEntity requireAdmin(AppUserEntity user) {
        if (!isAdmin(user)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acesso restrito a administradores.");
        }
        return user;
    }
}
