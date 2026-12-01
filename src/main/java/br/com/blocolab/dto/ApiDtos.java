package br.com.blocolab.dto;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class ApiDtos {

    private ApiDtos() {
    }

    @JsonPropertyOrder({"index", "data", "previousHash", "nonce"})
    public record BlockPayload(
            @Min(0) long index,
            @NotNull @Size(max = 500) String data,
            @NotBlank @Pattern(regexp = "^[a-fA-F0-9]{64}$") String previousHash,
            @Min(0) long nonce
    ) {
    }

    public record HashRequest(
            @NotNull @Size(max = 5000) String text,
            String referenceHash
    ) {
    }

    public record HashResponse(
            String text,
            String hash,
            Integer changedPositions
    ) {
    }

    public record BlockHashRequest(
            @Min(0) long index,
            @NotNull @Size(max = 500) String data,
            @NotBlank @Pattern(regexp = "^[a-fA-F0-9]{64}$") String previousHash,
            @Min(0) long nonce,
            String referenceHash
    ) {
    }

    public record BlockHashResponse(
            long index,
            String data,
            String previousHash,
            long nonce,
            String serialized,
            String hash,
            Integer changedPositions
    ) {
    }

    public record ChainInspectRequest(
            @NotEmpty @Valid List<BlockPayload> blocks
    ) {
    }

    public record InspectedBlockDto(
            long index,
            String data,
            String previousHash,
            long nonce,
            String hash,
            String expectedPreviousHash,
            boolean matchesPrevious,
            boolean isValid
    ) {
    }

    public record ChainResponse(
            String genesisHash,
            List<BlockPayload> blocks,
            List<InspectedBlockDto> inspected
    ) {
    }

    public record ConceptDto(
            String id,
            String title,
            String description,
            List<String> prerequisites,
            ActivityMetaDto activity
    ) {
    }

    public record ActivityMetaDto(
            String title,
            String card,
            String detail,
            String goal
    ) {
    }

    public record QuestionDto(
            String id,
            String concept,
            String prompt,
            List<String> options,
            int correct,
            String explanation,
            String review
    ) {
    }

    public record PerceptionItemDto(
            String id,
            String label
    ) {
    }

    public record CurriculumResponse(
            String genesisHash,
            List<ConceptDto> concepts,
            Map<String, ActivityMetaDto> activity,
            List<QuestionDto> preQuestions,
            List<QuestionDto> postQuestions,
            Map<String, List<QuestionDto>> challenges,
            List<PerceptionItemDto> perceptionItems
    ) {
    }

    public record EvidenceItemDto(
            String id,
            String concept,
            boolean correct
    ) {
    }

    public record ScoreDto(
            int correct,
            int total,
            int percent
    ) {
    }

    public record RecommendationDto(
            String target,
            int count,
            Integer percent,
            String action,
            String reason
    ) {
    }

    public record AttemptDto(
            String id,
            String concept,
            boolean correct,
            Integer selectedOption
    ) {
    }

    public record PerceptionDto(
            Map<String, Integer> ratings,
            String note
    ) {
    }

    public record SessionStateResponse(
            UUID sessionId,
            Map<String, Integer> pre,
            Map<String, Integer> post,
            Map<String, Boolean> experimented,
            List<AttemptDto> attempts,
            PerceptionDto perception,
            ScoreDto preScore,
            ScoreDto postScore,
            Map<String, RecommendationDto> recommendations,
            String storageBackend
    ) {
    }

    public record QuizAnswerRequest(
            @NotBlank String questionId,
            @NotBlank @Pattern(regexp = "^(PRE|POST)$") String assessmentType,
            @Min(0) @Max(2) int selectedOption
    ) {
    }

    public record ChallengeAttemptRequest(
            @NotBlank String questionId,
            @Min(0) @Max(2) int selectedOption
    ) {
    }

    public record PerceptionSubmitRequest(
            @NotNull Map<String, Integer> ratings,
            @Size(max = 1200) String note
    ) {
    }
}
