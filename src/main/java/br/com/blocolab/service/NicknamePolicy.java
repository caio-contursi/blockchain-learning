package br.com.blocolab.service;

import br.com.blocolab.repository.AppUserRepository;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

@Component
public class NicknamePolicy {
    private static final Pattern CHARACTERS = Pattern.compile("[^A-Za-z0-9_-]");
    private static final Set<String> RESERVED = Set.of(
            "admin", "administrator", "administrador", "ajuda", "blocklab", "block-lab", "bloco-lab",
            "help", "moderador", "moderator", "root", "sistema", "staff", "suporte", "support", "system"
    );

    private final AppUserRepository users;

    public NicknamePolicy(AppUserRepository users) {
        this.users = users;
    }

    public List<String> validate(String nickname) {
        List<String> problems = validateFormat(nickname);
        return problems.isEmpty() && users.existsByNicknameLower(normalize(nickname))
                ? List.of("nickname.taken")
                : problems;
    }

    public static List<String> validateFormat(String nickname) {
        String value = Objects.requireNonNullElse(nickname, "");
        List<String> problems = new ArrayList<>();
        if (value.length() < 3 || value.length() > 20) {
            problems.add("nickname.length");
        }
        if (CHARACTERS.matcher(value).find()) {
            problems.add("nickname.characters");
        }
        if (RESERVED.contains(normalize(value))) {
            problems.add("nickname.reserved");
        }
        return List.copyOf(problems);
    }

    public static String normalize(String nickname) {
        return nickname.toLowerCase(Locale.ROOT);
    }
}
