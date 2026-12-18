package br.com.blocolab.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** The owner's optional profile photo (Goal 23, ACC-14). PNG, JPEG or WebP, checked by content. */
@Service
@Transactional
public class ProfilePhotoService {
    public static final int MAX_BYTES = 1024 * 1024;

    private final JdbcTemplate jdbc;

    public ProfilePhotoService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Photo(String contentType, byte[] data, Instant updatedAt) {}

    /** The media type the bytes really are, or empty when they are not a PNG, JPEG or WebP image. */
    public static Optional<String> sniff(byte[] data) {
        if (data == null) return Optional.empty();
        if (data.length >= 8 && (data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G'
                && data[4] == 0x0D && data[5] == 0x0A && data[6] == 0x1A && data[7] == 0x0A) {
            return Optional.of("image/png");
        }
        if (data.length >= 3 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8 && (data[2] & 0xFF) == 0xFF) {
            return Optional.of("image/jpeg");
        }
        // RIFF....WEBP followed by a VP8 , VP8L or VP8X chunk; a bare 12-byte header is not an image.
        if (data.length >= 16 && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
                && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P'
                && data[12] == 'V' && data[13] == 'P' && data[14] == '8'
                && (data[15] == ' ' || data[15] == 'L' || data[15] == 'X')) {
            return Optional.of("image/webp");
        }
        return Optional.empty();
    }

    /** Saves or replaces the photo; returns the error code when it is refused. */
    public Optional<String> save(UUID userId, byte[] data) {
        if (data == null || data.length == 0) return Optional.of("photo.required");
        if (data.length > MAX_BYTES) return Optional.of("photo.tooLarge");
        Optional<String> type = sniff(data);
        if (type.isEmpty()) return Optional.of("photo.type");
        Timestamp now = Timestamp.from(Instant.now());
        int updated = jdbc.update("update profile_photos set content_type = ?, data = ?, updated_at = ? where user_id = ?",
                type.get(), data, now, userId);
        if (updated == 0) {
            jdbc.update("insert into profile_photos (user_id, content_type, data, updated_at) values (?, ?, ?, ?)",
                    userId, type.get(), data, now);
        }
        return Optional.empty();
    }

    @Transactional(readOnly = true)
    public Optional<Photo> find(UUID userId) {
        return jdbc.query("select content_type, data, updated_at from profile_photos where user_id = ?",
                (rs, row) -> new Photo(rs.getString(1), rs.getBytes(2), rs.getTimestamp(3).toInstant()), userId)
                .stream().findFirst();
    }

    public void delete(UUID userId) {
        jdbc.update("delete from profile_photos where user_id = ?", userId);
    }
}
