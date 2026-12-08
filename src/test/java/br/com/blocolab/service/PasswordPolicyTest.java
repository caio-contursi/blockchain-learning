package br.com.blocolab.service;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PasswordPolicyTest {
    // Covers: ACC-07
    @Test
    void checksCompositionAndAcceptsAnUnrelatedStrongPassword() {
        assertThat(PasswordPolicy.validate("senha123", "leitor@example.test", "aluno_01"))
                .contains("password.minLength", "password.uppercase", "password.symbol");
        assertThat(PasswordPolicy.validate(null, null, null))
                .containsExactly("password.minLength", "password.uppercase", "password.lowercase",
                        "password.number", "password.symbol");
        assertThat(PasswordPolicy.validate("Bl0ck!Lab-2026", "leitor@example.test", "aluno_01")).isEmpty();
        assertThat(PasswordPolicy.validate("Abcdef1234 ", null, null)).containsExactly("password.symbol");
    }

    // Covers: ACC-07
    @Test
    void rejectsCommonPasswordsAndAccountIdentifiersRegardlessOfCase() {
        assertThat(PasswordPolicy.validate("PassWord123", null, null)).contains("password.common");
        assertThat(PasswordPolicy.validate("LEITOR-Aluno_01!9", "Leitor@example.test", "ALUNO_01"))
                .containsExactlyElementsOf(List.of("password.containsEmail", "password.containsNickname"));
    }

    @Test
    void respectsTheBcryptUtf8LimitWithoutCountingSurrogatePairsTwice() {
        assertThat(PasswordPolicy.validate("Aa1!" + "😀".repeat(17), null, null)).isEmpty();
        assertThat(PasswordPolicy.validate("Aa1!" + "😀".repeat(18), null, null))
                .containsExactly("password.maxBytes");
        assertThat(PasswordPolicy.validate("Aa1!" + "😀".repeat(5), null, null))
                .containsExactly("password.minLength");
    }
}
