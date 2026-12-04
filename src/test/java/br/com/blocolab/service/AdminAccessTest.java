package br.com.blocolab.service;

import br.com.blocolab.domain.AppUserEntity;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AdminAccessTest {
    private static AppUserEntity user(String nickname) {
        AppUserEntity user = new AppUserEntity();
        user.setNickname(nickname);
        user.setNicknameLower(NicknamePolicy.normalize(nickname));
        return user;
    }

    @Test
    void shouldRecognizeListedNicknamesIgnoringCaseAndSpaces() {
        AdminAccess access = new AdminAccess(" Professora , admin_Caio ,, ");
        assertThat(access.isAdmin(user("professora"))).isTrue();
        assertThat(access.isAdmin(user("ADMIN_CAIO"))).isTrue();
        assertThat(access.isAdmin(user("aluno_1"))).isFalse();
        assertThat(access.isAdmin(null)).isFalse();
    }

    @Test
    void shouldTreatAnEmptyListAsNoAdmins() {
        AdminAccess access = new AdminAccess("");
        assertThat(access.nicknames()).isEmpty();
        assertThat(access.isAdmin(user("professora"))).isFalse();
        assertThatThrownBy(() -> access.require(user("professora")))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        failure -> assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }
}
