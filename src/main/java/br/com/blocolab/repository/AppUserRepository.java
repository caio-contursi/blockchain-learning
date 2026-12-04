package br.com.blocolab.repository;

import br.com.blocolab.domain.AppUserEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface AppUserRepository extends JpaRepository<AppUserEntity, UUID> {
    Optional<AppUserEntity> findByEmailLower(String emailLower);

    @Query("select user.passwordHash from AppUserEntity user where user.emailLower = :emailLower")
    Optional<String> findPasswordHashByEmailLower(String emailLower);

    Optional<AppUserEntity> findByNicknameLower(String nicknameLower);

    @Query("select user.passwordHash from AppUserEntity user where user.nicknameLower = :nicknameLower")
    Optional<String> findPasswordHashByNicknameLower(String nicknameLower);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select user from AppUserEntity user where user.nicknameLower = :nicknameLower")
    Optional<AppUserEntity> findLockedByNicknameLower(String nicknameLower);

    boolean existsByNicknameLower(String nicknameLower);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select user from AppUserEntity user where user.emailLower = :emailLower")
    Optional<AppUserEntity> findLockedByEmailLower(String emailLower);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select user from AppUserEntity user where user.id = :id")
    Optional<AppUserEntity> findLockedById(UUID id);
}
