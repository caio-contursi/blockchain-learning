package br.com.blocolab.service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public final class PasswordPolicy {
    private static final int MIN_CHARACTERS = 10;
    // BCrypt accepts at most 72 bytes of a UTF-8 password.
    private static final int MAX_BYTES = 72;
    private static final Pattern UPPERCASE = Pattern.compile("\\p{Lu}");
    private static final Pattern LOWERCASE = Pattern.compile("\\p{Ll}");
    private static final Pattern NUMBER = Pattern.compile("\\p{Nd}");
    private static final Pattern SYMBOL = Pattern.compile("[\\p{P}\\p{S}]");
    private static final Set<String> COMMON_PASSWORDS = loadCommonPasswords();

    private PasswordPolicy() {}

    public static List<String> validate(String password, String email, String nickname) {
        String value = Objects.requireNonNullElse(password, "");
        List<String> problems = new ArrayList<>();
        if (value.codePointCount(0, value.length()) < MIN_CHARACTERS) {
            problems.add("password.minLength");
        }
        if (!fitsBcrypt(value)) {
            problems.add("password.maxBytes");
        }
        if (!UPPERCASE.matcher(value).find()) {
            problems.add("password.uppercase");
        }
        if (!LOWERCASE.matcher(value).find()) {
            problems.add("password.lowercase");
        }
        if (!NUMBER.matcher(value).find()) {
            problems.add("password.number");
        }
        if (!SYMBOL.matcher(value).find()) {
            problems.add("password.symbol");
        }

        String folded = value.toLowerCase(Locale.ROOT);
        String address = Objects.requireNonNullElse(email, "").strip();
        int separator = address.lastIndexOf('@');
        if (separator > 0 && folded.contains(address.substring(0, separator).toLowerCase(Locale.ROOT))) {
            problems.add("password.containsEmail");
        }
        if (nickname != null && !nickname.isEmpty() && folded.contains(NicknamePolicy.normalize(nickname))) {
            problems.add("password.containsNickname");
        }
        if (COMMON_PASSWORDS.contains(folded)) {
            problems.add("password.common");
        }
        return List.copyOf(problems);
    }

    static boolean fitsBcrypt(String password) {
        return password != null && password.getBytes(StandardCharsets.UTF_8).length <= MAX_BYTES;
    }

    private static Set<String> loadCommonPasswords() {
        // Mark Burnett's public-domain XATO dataset, password-only top 10,000 from SecLists.
        // https://github.com/danielmiessler/SecLists/blob/2e3e92569043d24297ca6c35070078e5cf41651e/Passwords/Common-Credentials/xato-net-10-million-passwords-10000.txt
        var source = Objects.requireNonNull(
                PasswordPolicy.class.getResourceAsStream("/security/common-passwords.txt"),
                "Common password list is missing");
        try (var reader = new BufferedReader(new InputStreamReader(source, StandardCharsets.UTF_8))) {
            return reader.lines()
                    .filter(line -> !line.isEmpty())
                    .map(line -> line.toLowerCase(Locale.ROOT))
                    .collect(Collectors.toUnmodifiableSet());
        } catch (IOException exception) {
            throw new IllegalStateException("Failed to read the common password list", exception);
        }
    }
}
