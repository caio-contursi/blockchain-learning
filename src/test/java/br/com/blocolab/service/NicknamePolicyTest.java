package br.com.blocolab.service;

import br.com.blocolab.repository.AppUserRepository;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class NicknamePolicyTest {
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final NicknamePolicy policy = new NicknamePolicy(users);

    @Test
    void rejectsIncorrectLengthsCharactersAndReservedNamesBeforeQuerying() {
        assertThat(policy.validate("ab")).containsExactly("nickname.length");
        assertThat(policy.validate("a".repeat(21))).containsExactly("nickname.length");
        assertThat(policy.validate("nick\n")).containsExactly("nickname.characters");
        assertThat(policy.validate("SuPoRtE")).containsExactly("nickname.reserved");
        assertThat(policy.validate("BLOCKLAB")).containsExactly("nickname.reserved");
        verifyNoInteractions(users);
    }

    @Test
    void acceptsAllowedCharactersAndChecksUniquenessUsingTheLowercaseNickname() {
        when(users.existsByNicknameLower("rede-01_br")).thenReturn(true);
        assertThat(policy.validate("Rede-01_BR")).containsExactly("nickname.taken");
        assertThat(policy.validate("R_2")).isEmpty();
        assertThat(policy.validate("a".repeat(20))).isEmpty();
    }
}
